"""Email operations routes: batch fetch, list, detail, extract."""

from __future__ import annotations

import re
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Query

from hx_email.api.dependencies import require_user
from hx_email.api.schemas import BatchEmailRequest
from hx_email.api.serializers import (
    serialize_batch_email_page,
    serialize_message_page,
    serialize_message_times,
)
from hx_email.config import Settings
from hx_email.server.mail.impl.email_service import (
    batch_fetch_emails,
    extract_verification_code,
    fetch_emails,
    get_email_detail,
)
from hx_email.server.mail.verification import MailboxProvider

MAIL_SERVER_STATUS: int = 502


# 上游 IMAP/Graph 失败 -> 502 + 原因, 不冒成 500
# 决策记录: .agents/notes/implemented/bug-fix/2026-12-29-mail-server-errors-502.md
@contextmanager
def mail_server_errors() -> Iterator[None]:
    try:
        yield
    except (RuntimeError, OSError) as exc:
        detail: str = f"邮件服务器请求失败: {exc}"
        raise HTTPException(status_code=MAIL_SERVER_STATUS, detail=detail) from exc


def register_email_ops_routes(
    router: APIRouter,
    settings: Settings,
    mailbox_provider: MailboxProvider,
) -> None:
    """Register email operations endpoints."""

    @router.post("/emails/batch")
    def batch_fetch(
        payload: BatchEmailRequest,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        page: dict[str, object] = batch_fetch_emails(
            settings,
            mailbox_provider,
            payload.account_ids,
            user.id,
            folders=payload.folders,
            skip=payload.skip,
            top=payload.top,
        )
        return serialize_batch_email_page(page)

    # Must be registered before catch-all /emails/{email_addr}
    @router.get("/emails/{email_addr}/extract-verification")
    def extract_verification(
        email_addr: str,
        code_length: Annotated[int | None, Query()] = None,
        code_regex: Annotated[str | None, Query()] = None,
        code_source: Annotated[str, Query()] = "all",
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            compiled = re.compile(code_regex) if code_regex else None
        except re.error as exc:
            raise HTTPException(status_code=400, detail=f"Invalid regex: {exc}") from exc
        _ = compiled
        with mail_server_errors():
            return extract_verification_code(
                settings,
                mailbox_provider,
                email_addr,
                user.id,
                code_length=code_length,
                code_regex=code_regex,
                code_source=code_source,
            )

    # Canonical plural path; singular /email/... kept as a deprecated alias
    @router.get("/email/{email_addr}/{message_id}", deprecated=True)
    @router.get("/emails/{email_addr}/{message_id}")
    def email_detail(
        email_addr: str,
        message_id: str,
        folder: Annotated[str, Query()] = "inbox",
        method: Annotated[str | None, Query()] = None,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        with mail_server_errors():
            try:
                detail: dict[str, object] = get_email_detail(
                    settings,
                    mailbox_provider,
                    email_addr,
                    user.id,
                    message_id,
                    folder=folder,
                    method=method,
                )
            except ValueError as exc:
                raise HTTPException(status_code=404, detail=str(exc)) from exc
        return serialize_message_times(detail)

    # Catch-all list endpoint, registered last
    @router.get("/emails/{email_addr}")
    def email_list(
        email_addr: str,
        folder: Annotated[str, Query()] = "inbox",
        skip: Annotated[int, Query()] = 0,
        top: Annotated[int, Query()] = 20,
        method: Annotated[str | None, Query()] = None,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        with mail_server_errors():
            listing: dict[str, object] = fetch_emails(
                settings,
                mailbox_provider,
                email_addr,
                user.id,
                folder=folder,
                skip=skip,
                top=top,
                method=method,
            )
        return serialize_message_page(listing, "emails")
