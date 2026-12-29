import re

from hx_email.server.mail.email_accounts import EmailAccount
from hx_email.server.mail.mail_pool import MailPoolEntry
from hx_email.server.mail.temp_mail import TempMailbox
from hx_email.server.mail.usable_emails import GroupInfo, UsableEmail
from hx_email.server.mail.verification import VerificationMatch, VerificationReading
from hx_email.server.workspace.groups import Group, Tag
from hx_email.server.workspace.overview import WorkbenchOverview
from hx_email.server.workspace.platforms import Platform, PlatformBinding, PlatformCandidate
from hx_email.server.workspace.workbench import WorkbenchEmail

OAUTH_PROVIDERS: set[str] = {"outlook", "outlook_oauth"}


def effective_imap_password(account: EmailAccount) -> str:
    if account.imap_password:
        return account.imap_password
    if account.refresh_token and not account.client_id and account.provider not in OAUTH_PROVIDERS:
        return account.refresh_token
    return ""


def serialize_usable_email(usable_email: UsableEmail) -> dict[str, object]:
    return {
        "id": usable_email.id,
        "address": usable_email.address,
        "label": usable_email.label,
        "kind": usable_email.kind,
        "status": usable_email.status,
        "created_at": usable_email.created_at,
        "group": serialize_group(usable_email.group),
        "email_account_id": usable_email.email_account_id,
        "notify_enabled": usable_email.notify_enabled,
    }


def serialize_group(group: Group | GroupInfo | None) -> dict[str, object] | None:
    if group is None:
        return None
    return {
        "id": group.id,
        "name": group.name,
        "color": group.color,
        "proxy_url": group.proxy_url,
        # GroupInfo (joined-row projection) has no notify flag; default to on
        "notify_enabled": getattr(group, "notify_enabled", True),
    }


def serialize_tag(tag: Tag) -> dict[str, object]:
    return {"id": tag.id, "name": tag.name, "color": tag.color}


def serialize_platform(platform: Platform) -> dict[str, object]:
    return {"id": platform.id, "name": platform.name, "binding_count": platform.binding_count}


def serialize_platform_binding(binding: PlatformBinding) -> dict[str, object]:
    return {
        "id": binding.id,
        "usable_email_id": binding.usable_email_id,
        "platform": serialize_platform(binding.platform),
        "status": binding.status,
        "notes": binding.notes,
    }


def serialize_platform_candidate(candidate: PlatformCandidate) -> dict[str, object]:
    return {"name": candidate.name, "source": candidate.source}


def serialize_workbench_email(usable_email: WorkbenchEmail) -> dict[str, object]:
    return {
        "id": usable_email.id,
        "address": usable_email.address,
        "label": usable_email.label,
        "kind": usable_email.kind,
        "status": usable_email.status,
        "created_at": usable_email.created_at,
        "group": serialize_group(usable_email.group),
        "tags": [serialize_tag(tag) for tag in usable_email.tags],
        "platform_binding_count": usable_email.platform_binding_count,
    }


def serialize_workbench_overview(overview: WorkbenchOverview) -> dict[str, object]:
    return {
        "usable_email_count": overview.usable_email_count,
        "active_email_count": overview.active_email_count,
        "account_count": overview.account_count,
        "temp_email_count": overview.temp_email_count,
        "platform_count": overview.platform_count,
        "binding_count": overview.binding_count,
        "pool_available_count": overview.pool_available_count,
        "pool_claimed_count": overview.pool_claimed_count,
        "verification_count": overview.verification_count,
    }


def serialize_temp_mailbox(mailbox: TempMailbox) -> dict[str, object]:
    return {
        "id": mailbox.usable_email_id,
        "address": mailbox.address,
        "label": mailbox.label,
        "kind": "temp",
        "status": mailbox.status,
        "created_at": mailbox.created_at,
        "provider": mailbox.provider,
        "email_account_id": mailbox.email_account_id,
    }


# imap_password 只写不读: 只回 has_imap_password
# 决策记录: .agents/notes/implemented/bug-fix/2026-12-29-account-password-write-only.md
def serialize_email_account(account: EmailAccount) -> dict[str, object]:
    imap_password: str = effective_imap_password(account)
    return {
        "id": account.id,
        "provider": account.provider,
        "primary_address": account.primary_address,
        "display_name": account.display_name,
        "status": account.status,
        "imap_host": account.imap_host,
        "imap_port": account.imap_port,
        "username": account.username,
        "client_id": account.client_id,
        "refresh_token": "",
        "has_imap_password": bool(imap_password),
        "has_refresh_token": bool(account.refresh_token),
        "group_id": account.group_id,
        "remark": account.remark,
        "telegram_enabled": account.telegram_enabled,
        "last_refresh_at": account.last_refresh_at,
        "created_at": account.created_at,
        "last_fetch_at": account.last_fetch_at,
        "refresh_failed_at": account.refresh_failed_at,
        "primary_usable_email": serialize_usable_email(account.primary_usable_email),
        "usable_emails": [
            serialize_usable_email(usable_email) for usable_email in account.usable_emails
        ],
    }


def serialize_mail_pool_entry(entry: MailPoolEntry) -> dict[str, object]:
    return {
        "id": entry.id,
        "usable_email": serialize_usable_email(entry.usable_email),
        "status": entry.status,
        "claim_key": entry.claim_key,
        "claimed_project_key": entry.claimed_project_key,
        "completed_project_key": entry.completed_project_key,
    }


def serialize_verification_match(match: VerificationMatch) -> dict[str, object]:
    return {
        "code": match.code,
        "link": match.link,
        "recipient_address": match.recipient_address,
        "certainty": match.certainty,
        "subject": match.subject,
    }


def serialize_verification_reading(reading: VerificationReading) -> dict[str, object]:
    return {
        "usable_email": serialize_usable_email(reading.usable_email),
        "matches": [serialize_verification_match(match) for match in reading.matches],
    }


# 库内消息时间是无时区的 UTC 文本, 出 API 时统一补成 ISO 8601 + Z
# 决策记录: .agents/notes/implemented/bug-fix/2026-12-30-message-times-utc-iso.md
NAIVE_TIMESTAMP: re.Pattern[str] = re.compile(
    r"^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$"
)
MESSAGE_TIME_KEYS: tuple[str, ...] = ("received_at", "created_at", "date")


def utc_iso(value: object) -> object:
    if not isinstance(value, str):
        return value
    match: re.Match[str] | None = NAIVE_TIMESTAMP.match(value.strip())
    if match is None:
        return value
    return f"{match.group(1)}T{match.group(2)}Z"


def serialize_message_times(message: dict[str, object]) -> dict[str, object]:
    tagged: dict[str, object] = {
        key: utc_iso(message[key]) for key in MESSAGE_TIME_KEYS if key in message
    }
    return {**message, **tagged}


def serialize_message_page(page: dict[str, object], key: str) -> dict[str, object]:
    """Tag the times of every message under page[key]."""
    items: object = page.get(key)
    if not isinstance(items, list):
        return page
    return {**page, key: [serialize_message_times(item) for item in items]}


def serialize_batch_email_page(page: dict[str, object]) -> dict[str, object]:
    results: object = page.get("results")
    if not isinstance(results, list):
        return page
    return {**page, "results": [serialize_message_page(item, "emails") for item in results]}


def serialize_email_account_brief(account: EmailAccount) -> dict[str, object]:
    """列表视图: 不含凭证与 IMAP 连接字段, 别名只留地址级字段; 详情走 GET /email-accounts/{id}."""
    return {
        "id": account.id,
        "provider": account.provider,
        "primary_address": account.primary_address,
        "display_name": account.display_name,
        "status": account.status,
        "has_imap_password": bool(effective_imap_password(account)),
        "has_refresh_token": bool(account.refresh_token),
        "group_id": account.group_id,
        "remark": account.remark,
        "telegram_enabled": account.telegram_enabled,
        "last_refresh_at": account.last_refresh_at,
        "created_at": account.created_at,
        "last_fetch_at": account.last_fetch_at,
        "refresh_failed_at": account.refresh_failed_at,
        "usable_emails": [
            {
                "id": usable_email.id,
                "address": usable_email.address,
                "label": usable_email.label,
                "kind": usable_email.kind,
                "status": usable_email.status,
            }
            for usable_email in account.usable_emails
        ],
    }
