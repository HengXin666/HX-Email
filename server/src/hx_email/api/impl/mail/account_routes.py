from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, status

from hx_email.api.dependencies import require_user
from hx_email.api.schemas import (
    AccountUpdate,
    AliasCreate,
    EmailAccountCreate,
    RemarkUpdate,
)
from hx_email.api.serializers import (
    serialize_email_account,
    serialize_email_account_brief,
    serialize_usable_email,
)
from hx_email.config import Settings
from hx_email.server.mail.email_accounts import (
    DuplicateUsableEmailError,
    InvalidAliasAddressError,
    add_alias_to_email_account,
    add_email_account,
    deactivate_email_account,
    get_email_account,
)
from hx_email.server.mail.imap.impl.address_guard import validate_mail_host
from hx_email.server.mail.impl.accounts import (
    delete_email_account,
    delete_email_account_by_email,
    list_email_accounts_enhanced,
    search_email_accounts,
    update_account_remark,
    update_email_account,
)
from hx_email.server.mail.impl.accounts.account_helpers import InvalidPrimaryAddressError
from hx_email.server.mail.impl.patrol.options import assert_group_allows_provider

# view=brief 每行约为完整行的一半且不带凭证, 允许单页更大以减少往返
# .agents/notes/implemented/architecture/2026-12-29-account-list-brief-view.md
FULL_MAX_PAGE_SIZE: int = 200
BRIEF_MAX_PAGE_SIZE: int = 1000


# 空密码 = 不修改 (只写语义)
# 决策记录: .agents/notes/implemented/bug-fix/2026-12-29-account-password-write-only.md
# imap_host 报错写明邮件服务器
# 决策记录: .agents/notes/implemented/bug-fix/2026-12-29-mail-host-error-wording.md
def register_email_account_routes(router: APIRouter, settings: Settings) -> None:
    @router.post("/email-accounts", status_code=status.HTTP_201_CREATED)
    def create_email_account(
        payload: EmailAccountCreate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            account = add_email_account(
                settings,
                user.id,
                payload.provider,
                payload.primary_address,
                payload.display_name,
                payload.imap_host,
                payload.imap_port,
                payload.username,
                payload.imap_password,
                payload.client_id,
                payload.refresh_token,
                payload.alias_addresses,
            )
        except InvalidAliasAddressError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        except DuplicateUsableEmailError as error:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        return serialize_email_account(account)

    # ── Static GET routes MUST be registered BEFORE /{account_id} ──
    @router.get("/email-accounts/search")
    def search_accounts(
        q: str,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        accounts = search_email_accounts(settings, user.id, q)
        return {
            "accounts": [serialize_email_account(a) for a in accounts],
            "total": len(accounts),
        }

    @router.get("/email-accounts")
    def get_accounts_enhanced(
        authorization: Annotated[str | None, Header()] = None,
        group_id: int | None = None,
        page: int = 1,
        page_size: int = 50,
        search: str | None = None,
        sort_by: str | None = None,
        sort_order: str | None = None,
        tag_id: int | None = None,
        tag_ids: str | None = None,
        min_age_days: int | None = None,
        max_age_days: int | None = None,
        view: str | None = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        brief: bool = view == "brief"
        if (min_age_days is not None and min_age_days < 0) or (
            max_age_days is not None and max_age_days < 0
        ):
            raise HTTPException(
                status_code=422, detail="min_age_days/max_age_days must be non-negative"
            )
        if min_age_days is not None and max_age_days is not None and min_age_days > max_age_days:
            raise HTTPException(status_code=422, detail="min_age_days must not exceed max_age_days")
        parsed_tag_ids: list[int] | None = None
        if tag_ids:
            try:
                parsed_tag_ids = [int(t.strip()) for t in tag_ids.split(",") if t.strip()]
            except ValueError:
                parsed_tag_ids = []
        result = list_email_accounts_enhanced(
            settings,
            user.id,
            group_id=group_id,
            page=page,
            page_size=page_size,
            search=search,
            sort_by=sort_by,
            sort_order=sort_order,
            tag_id=tag_id,
            tag_ids=parsed_tag_ids,
            min_age_days=min_age_days,
            max_age_days=max_age_days,
            max_page_size=BRIEF_MAX_PAGE_SIZE if brief else FULL_MAX_PAGE_SIZE,
        )
        serialize = serialize_email_account_brief if brief else serialize_email_account
        total_pages = max(1, (result.total_count + result.page_size - 1) // result.page_size)
        return {
            "accounts": [serialize(a) for a in result.accounts],
            "pagination": {
                "page": result.page,
                "page_size": result.page_size,
                "total_count": result.total_count,
                "total_pages": total_pages,
            },
        }

    # ── Parameterized routes with {account_id} ──
    @router.get("/email-accounts/{account_id}")
    def get_account(
        account_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        account = get_email_account(settings, user.id, account_id)
        if account is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return serialize_email_account(account)

    @router.post("/email-accounts/{account_id}/aliases", status_code=status.HTTP_201_CREATED)
    def create_account_alias(
        account_id: int,
        payload: AliasCreate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            alias = add_alias_to_email_account(
                settings,
                user.id,
                account_id,
                payload.address,
                payload.label or payload.address,
            )
        except InvalidAliasAddressError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        except DuplicateUsableEmailError as error:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
        if alias is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return serialize_usable_email(alias)

    @router.post("/email-accounts/{account_id}/deactivate")
    def deactivate_account(
        account_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        account = deactivate_email_account(settings, user.id, account_id)
        if account is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return serialize_email_account(account)

    @router.put("/email-accounts/{account_id}")
    def update_account(
        account_id: int,
        payload: AccountUpdate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        if payload.imap_host is not None and payload.imap_host.strip():
            try:
                validate_mail_host(payload.imap_host)
            except ValueError as error:
                raise HTTPException(status_code=422, detail=str(error)) from error
        if payload.group_id is not None:
            existing = get_email_account(settings, user.id, account_id)
            if existing is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
                )
            effective_provider: str = payload.provider or existing.provider
            try:
                assert_group_allows_provider(
                    settings, user.id, payload.group_id, effective_provider
                )
            except ValueError as error:
                raise HTTPException(status_code=422, detail=str(error)) from error
        try:
            account = update_email_account(
                settings,
                user.id,
                account_id,
                email=payload.email,
                password=payload.password or None,
                client_id=payload.client_id,
                refresh_token=payload.refresh_token,
                group_id=payload.group_id,
                remark=payload.remark,
                status=payload.status,
                provider=payload.provider,
                imap_host=payload.imap_host,
                imap_port=payload.imap_port,
            )
        except InvalidPrimaryAddressError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        except DuplicateUsableEmailError as error:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        if account is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return serialize_email_account(account)

    @router.delete("/email-accounts/{account_id}")
    def delete_account(
        account_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        if not delete_email_account(settings, user.id, account_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return {"success": True}

    @router.patch("/email-accounts/{account_id}/remark")
    def update_account_remark_handler(
        account_id: int,
        payload: RemarkUpdate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        account = update_account_remark(settings, user.id, account_id, payload.remark)
        if account is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return serialize_email_account(account)

    @router.delete("/email-accounts/email/{email_addr:path}")
    def delete_account_by_email(
        email_addr: str,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        if not delete_email_account_by_email(settings, user.id, email_addr):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Email account not found"
            )
        return {"success": True}
