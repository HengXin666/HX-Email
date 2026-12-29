"""Inbox incremental UID watermark stays inside the inbox UID space (issue #41)."""

from pathlib import Path

from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate
from hx_email.server.mail import EmailAccountMailbox
from hx_email.server.mail.imap.message_store import get_latest_message_uid
from hx_email.server.mail.verification import MailboxMessage

from tests.test_account_mail_fetch import API, create_account, login_admin


def mail(uid: int, folder: str) -> MailboxMessage:
    return MailboxMessage(
        recipient_address="owner@example.com",
        subject=f"{folder} {uid}",
        body=f"Your code is {uid}",
        from_address="security@example.com",
        received_at="2026-07-04 10:00:00",
        message_id=str(uid),
    )


class FolderMailbox:
    """Per-folder UID spaces; honours since_uid like IMAP UID SEARCH does."""

    def __init__(self, folders: dict[str, list[MailboxMessage]]) -> None:
        self.folders: dict[str, list[MailboxMessage]] = folders
        self.since_uids: list[tuple[str, str]] = []

    def read_messages(
        self,
        email_account: EmailAccountMailbox,
        folder: str = "inbox",
        skip: int = 0,
        top: int = 50,
        since_uid: str = "",
    ) -> list[MailboxMessage]:
        _ = (email_account, skip, top)
        self.since_uids.append((folder, since_uid))
        floor: int = int(since_uid) if since_uid else 0
        return [m for m in self.folders.get(folder, []) if int(m.message_id or 0) > floor]


def test_new_inbox_mail_arrives_when_junk_uids_are_larger(tmp_path: Path) -> None:
    settings: Settings = Settings(data_dir=tmp_path)
    migrate(settings)
    # QQ 实测: 收件箱 8306-8312, 垃圾箱 47309-47317, 两套独立 UID 空间
    provider: FolderMailbox = FolderMailbox(
        {
            "inbox": [mail(uid, "inbox") for uid in range(8306, 8313)],
            "junk": [mail(uid, "junk") for uid in range(47309, 47318)],
        }
    )
    client: TestClient = TestClient(create_app(settings, mailbox_provider=provider))
    headers: dict[str, str] = login_admin(client, settings)
    account: dict[str, object] = create_account(client, headers)
    primary: dict[str, object] = account["primary_usable_email"]  # type: ignore[assignment]
    fetch_url: str = f"{API}/usable-emails/{primary['id']}/fetch-emails"

    first = client.post(fetch_url, headers=headers)
    provider.folders["inbox"].append(mail(8313, "inbox"))
    second = client.post(fetch_url, headers=headers)

    assert first.json()["messages_stored"] == 16
    assert second.json()["messages_stored"] == 1
    assert ("inbox", "8312") in provider.since_uids


def test_watermark_is_scoped_to_folder(tmp_path: Path) -> None:
    settings: Settings = Settings(data_dir=tmp_path)
    migrate(settings)
    provider: FolderMailbox = FolderMailbox(
        {"inbox": [mail(8312, "inbox")], "junk": [mail(47317, "junk")]}
    )
    client: TestClient = TestClient(create_app(settings, mailbox_provider=provider))
    headers: dict[str, str] = login_admin(client, settings)
    account: dict[str, object] = create_account(client, headers)
    primary: dict[str, object] = account["primary_usable_email"]  # type: ignore[assignment]
    client.post(f"{API}/usable-emails/{primary['id']}/fetch-emails", headers=headers)
    account_id: int = int(account["id"])  # type: ignore[call-overload]

    assert get_latest_message_uid(settings, account_id) == "8312"
    assert get_latest_message_uid(settings, account_id, "junk") == "47317"
