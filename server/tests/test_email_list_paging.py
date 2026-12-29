"""GET /emails/{addr} pages once: the provider applies skip/top (F-BE-03, #41)."""

from pathlib import Path

from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate
from hx_email.server.mail import EmailAccountMailbox, MailboxMessage
from hx_email.server.mail.graph.fallback_provider import FallbackMailProvider
from hx_email.server.mail.graph.graph_client import GraphReadResult

from tests.test_account_mail_fetch import API, create_account, login_admin

TOTAL: int = 5


def mail(uid: int) -> MailboxMessage:
    return MailboxMessage(
        recipient_address="owner@example.com",
        subject=f"mail {uid}",
        body="body",
        received_at="2026-07-04 10:00:00",
        message_id=str(uid),
    )


class PagingMailbox:
    """Newest first, sliced by skip/top like IMAPMailboxProvider."""

    def read_messages(
        self,
        email_account: EmailAccountMailbox,
        folder: str = "inbox",
        skip: int = 0,
        top: int = 50,
        since_uid: str = "",
    ) -> list[MailboxMessage]:
        _ = (email_account, folder, since_uid)
        newest_first: list[MailboxMessage] = [mail(uid) for uid in range(TOTAL, 0, -1)]
        return newest_first[skip : skip + top]


def list_page(tmp_path: Path, skip: int, top: int) -> dict[str, object]:
    settings: Settings = Settings(data_dir=tmp_path)
    migrate(settings)
    client: TestClient = TestClient(create_app(settings, mailbox_provider=PagingMailbox()))
    headers: dict[str, str] = login_admin(client, settings)
    create_account(client, headers)
    response = client.get(
        f"{API}/emails/owner@example.com", params={"skip": skip, "top": top}, headers=headers
    )
    assert response.status_code == 200
    body: dict[str, object] = response.json()
    return body


def ids(page: dict[str, object]) -> list[str]:
    emails: list[dict[str, object]] = page["emails"]  # type: ignore[assignment]
    return [str(item["id"]) for item in emails]


def test_second_page_is_not_empty(tmp_path: Path) -> None:
    page: dict[str, object] = list_page(tmp_path, skip=2, top=2)

    assert ids(page) == ["3", "2"]
    assert page["has_more"] is True


def test_last_page_reports_no_more(tmp_path: Path) -> None:
    page: dict[str, object] = list_page(tmp_path, skip=4, top=2)

    assert ids(page) == ["1"]
    assert page["has_more"] is False


def test_exact_full_page_reports_no_more(tmp_path: Path) -> None:
    page: dict[str, object] = list_page(tmp_path, skip=3, top=2)

    assert ids(page) == ["2", "1"]
    assert page["has_more"] is False


def test_graph_read_honours_skip(tmp_path: Path) -> None:
    settings: Settings = Settings(data_dir=tmp_path)
    provider: FallbackMailProvider = FallbackMailProvider(settings)
    newest_first: list[MailboxMessage] = [mail(uid) for uid in range(TOTAL, 0, -1)]
    provider._graph.read_messages_result = (  # type: ignore[method-assign]
        lambda account, folder="inbox", top=50: GraphReadResult(newest_first[:top], True)
    )
    account: EmailAccountMailbox = EmailAccountMailbox(
        id=1, provider="outlook", primary_address="owner@example.com"
    )

    page = provider.read_messages(account, skip=2, top=2)

    assert [m.message_id for m in page] == ["3", "2"]  # type: ignore[union-attr]
