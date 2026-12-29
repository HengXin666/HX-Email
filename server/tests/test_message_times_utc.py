"""Message times are stored as naive UTC and leave the API as ISO 8601 + Z (F-BE-05, #41)."""

import os
import time
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from hx_email.api.serializers import utc_iso
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import connect, migrate
from hx_email.server.mail import EmailAccountMailbox, MailboxMessage
from hx_email.server.mail.imap.helpers import parse_date

from tests.test_account_mail_fetch import API, create_account, login_admin

STORED: str = "2026-07-04 08:05:06"
TAGGED: str = "2026-07-04T08:05:06Z"


@pytest.fixture
def shanghai_clock() -> Iterator[None]:
    previous: str | None = os.environ.get("TZ")
    os.environ["TZ"] = "Asia/Shanghai"
    time.tzset()
    yield
    if previous is None:
        os.environ.pop("TZ", None)
    else:
        os.environ["TZ"] = previous
    time.tzset()


def test_parse_date_stores_utc_whatever_the_server_zone(shanghai_clock: None) -> None:
    assert parse_date("Sat, 04 Jul 2026 16:05:06 +0800") == STORED
    assert parse_date("Sat, 04 Jul 2026 08:05:06 +0000") == STORED


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (STORED, TAGGED),
        ("2026-07-04T08:05:06", TAGGED),
        ("2026-07-04 08:05:06.250", "2026-07-04T08:05:06.250Z"),
        (TAGGED, TAGGED),
        ("2026-07-04T16:05:06+08:00", "2026-07-04T16:05:06+08:00"),
        ("", ""),
        ("Sat, 04 Jul 2026 16:05:06 +0800", "Sat, 04 Jul 2026 16:05:06 +0800"),
        (None, None),
    ],
)
def test_utc_iso_tags_only_naive_timestamps(raw: object, expected: object) -> None:
    assert utc_iso(raw) == expected


class OneMessage:
    def read_messages(
        self,
        email_account: EmailAccountMailbox,
        folder: str = "inbox",
        skip: int = 0,
        top: int = 50,
        since_uid: str = "",
    ) -> list[MailboxMessage]:
        _ = (email_account, skip, top, since_uid)
        if folder != "inbox":
            return []
        return [
            MailboxMessage(
                recipient_address="owner@example.com",
                subject="code",
                body="Your code is 123456",
                from_address="security@example.com",
                received_at=STORED,
                message_id="7",
            )
        ]


def test_message_endpoints_emit_utc_iso(tmp_path: Path) -> None:
    settings: Settings = Settings(data_dir=tmp_path)
    migrate(settings)
    client: TestClient = TestClient(create_app(settings, mailbox_provider=OneMessage()))
    headers: dict[str, str] = login_admin(client, settings)
    account: dict[str, object] = create_account(client, headers)
    primary: dict[str, object] = account["primary_usable_email"]  # type: ignore[assignment]
    client.get(f"{API}/notifications", headers=headers)
    client.post(f"{API}/usable-emails/{primary['id']}/fetch-emails", headers=headers)
    with connect(settings) as conn:
        conn.execute("UPDATE fetched_messages SET created_at = ?", ("2026-07-04 08:06:00",))

    stored = client.get(f"{API}/usable-emails/{primary['id']}/messages", headers=headers).json()
    latest = client.get(f"{API}/overview/latest-messages", headers=headers).json()
    feed = client.get(f"{API}/notifications", params={"since_id": 0}, headers=headers).json()
    live = client.get(f"{API}/emails/owner@example.com", headers=headers).json()

    assert stored["messages"][0]["received_at"] == TAGGED
    assert stored["messages"][0]["created_at"] == "2026-07-04T08:06:00Z"
    assert latest["messages"][0]["received_at"] == TAGGED
    assert feed["notifications"][0]["received_at"] == TAGGED
    assert live["emails"][0]["date"] == TAGGED
