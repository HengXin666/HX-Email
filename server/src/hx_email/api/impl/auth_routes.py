import ipaddress
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Request, status

from hx_email.api.dependencies import bearer_token, require_admin, require_user
from hx_email.api.schemas import Credentials, EnabledToggle
from hx_email.config import Settings
from hx_email.database import connect
from hx_email.server.auth import (
    authenticate_token,
    create_session,
    login,
    login_rate_limiter,
    register_user,
    registration_enabled,
    revoke_session,
    set_registration_enabled,
    update_credentials,
)


def _is_ip_literal(value: str) -> bool:
    try:
        ipaddress.ip_address(value)
    except ValueError:
        return False
    return True


def _client_ip(request: Request) -> str:
    """Resolve the real client IP from trusted proxy headers.

    Cloudflare sets ``CF-Connecting-IP`` to the visitor IP and nginx
    overwrites ``X-Real-IP`` with ``$remote_addr``; both cannot be forged
    by end clients through the documented proxy chain. ``X-Forwarded-For``
    is only consulted when a trusted proxy header is already present, and
    only its rightmost entry (the one appended by nginx) is honored, so
    rotating the client-supplied prefix cannot reset the login rate limiter.
    """
    cf_ip: str | None = request.headers.get("cf-connecting-ip")
    if cf_ip and _is_ip_literal(cf_ip):
        return cf_ip
    real_ip: str | None = request.headers.get("x-real-ip")
    if real_ip and _is_ip_literal(real_ip):
        return real_ip
    if cf_ip or real_ip:
        forwarded: str | None = request.headers.get("x-forwarded-for")
        if forwarded:
            entries: list[str] = [part.strip() for part in forwarded.split(",") if part.strip()]
            if entries and _is_ip_literal(entries[-1]):
                return entries[-1]
    if request.client is not None:
        return request.client.host
    return "unknown"


def register_auth_routes(router: APIRouter, settings: Settings) -> None:
    @router.post("/auth/login")
    def log_in(credentials: Credentials, request: Request) -> dict[str, object]:
        client_ip: str = _client_ip(request)
        retry_after: float | None = login_rate_limiter.acquire(credentials.username, client_ip)
        if retry_after is not None:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="登录尝试过于频繁, 请稍后再试",
                headers={"Retry-After": str(int(retry_after))},
            )
        session = login(settings, credentials.username, credentials.password)
        if session is None:
            login_rate_limiter.record_failure(credentials.username, client_ip)
            raise HTTPException(status_code=401, detail="Invalid username or password")
        login_rate_limiter.record_success(credentials.username, client_ip)
        user, access_token = session
        return {
            "access_token": access_token,
            "user": {"id": user.id, "username": user.username, "is_admin": user.is_admin},
        }

    @router.get("/auth/me")
    def get_me(authorization: Annotated[str | None, Header()] = None) -> dict[str, object]:
        user = require_user(settings, authorization)
        return {"id": user.id, "username": user.username, "is_admin": user.is_admin}

    @router.put("/auth/me/credentials")
    def update_my_credentials(
        credentials: Credentials,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, dict[str, object]]:
        user = require_user(settings, authorization)
        updated_user = update_credentials(
            settings,
            user,
            credentials.username,
            credentials.password,
        )
        return {
            "user": {
                "id": updated_user.id,
                "username": updated_user.username,
                "is_admin": updated_user.is_admin,
            }
        }

    @router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
    def log_out(authorization: Annotated[str | None, Header()] = None) -> None:
        token = bearer_token(authorization)
        if authenticate_token(settings, token) is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        revoke_session(settings, token)

    @router.post("/auth/register", status_code=status.HTTP_201_CREATED)
    def register(credentials: Credentials) -> dict[str, object]:
        if not registration_enabled(settings):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Registration disabled"
            )
        user = register_user(settings, credentials.username, credentials.password)
        return {
            "access_token": create_session(settings, user),
            "user": {"id": user.id, "username": user.username, "is_admin": user.is_admin},
        }

    @router.get("/admin/settings/registration")
    def get_registration_setting(
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, bool]:
        require_admin(settings, authorization)
        return {"registration_enabled": registration_enabled(settings)}

    @router.put("/admin/settings/registration")
    def update_registration_setting(
        payload: EnabledToggle,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, bool]:
        require_admin(settings, authorization)
        return {"registration_enabled": set_registration_enabled(settings, payload.enabled)}

    @router.get("/admin/users")
    def list_registered_users(
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        require_admin(settings, authorization)
        with connect(settings) as connection:
            rows = connection.execute(
                """
                SELECT
                    users.id,
                    users.username,
                    users.is_admin,
                    COUNT(DISTINCT email_accounts.id) AS email_account_count,
                    COUNT(DISTINCT usable_emails.id) AS usable_email_count
                FROM users
                LEFT JOIN email_accounts ON email_accounts.user_id = users.id
                LEFT JOIN usable_emails ON usable_emails.user_id = users.id
                GROUP BY users.id, users.username, users.is_admin
                ORDER BY users.id
                """
            ).fetchall()
        return {
            "users": [
                {
                    "id": row["id"],
                    "username": row["username"],
                    "is_admin": bool(row["is_admin"]),
                    "email_account_count": row["email_account_count"],
                    "usable_email_count": row["usable_email_count"],
                }
                for row in rows
            ]
        }
