"""Account read APIs never echo the IMAP password; edits treat it as write-only."""

from pathlib import Path

from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate

API: str = "/api/v1"
SECRET: str = "imap-secret-123"


def _client(tmp_path: Path) -> tuple[TestClient, dict[str, str]]:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings))
    session: dict[str, str] = client.post(
        f"{API}/auth/login", json={"username": "admin", "password": "admin"}
    ).json()
    return client, {"Authorization": f"Bearer {session['access_token']}"}


def _create(client: TestClient, headers: dict[str, str]) -> dict[str, object]:
    response = client.post(
        f"{API}/email-accounts",
        json={
            "provider": "imap",
            "primary_address": "owner@example.com",
            "display_name": "Owner",
            "imap_host": "8.8.8.8",
            "imap_password": SECRET,
        },
        headers=headers,
    )
    assert response.status_code == 201
    return response.json()


def _stored_password(client: TestClient, headers: dict[str, str]) -> str:
    exported: dict[str, list[dict[str, str]]] = client.get(
        f"{API}/data/export", headers=headers
    ).json()
    return exported["email_accounts"][0]["imap_password"]


def test_account_responses_do_not_contain_imap_password(tmp_path: Path) -> None:
    client, headers = _client(tmp_path)
    created: dict[str, object] = _create(client, headers)
    listed = client.get(f"{API}/email-accounts", headers=headers)
    detail = client.get(f"{API}/email-accounts/{created['id']}", headers=headers)

    for body in (created, listed.json()["accounts"][0], detail.json()):
        assert "imap_password" not in body
        assert body["has_imap_password"] is True
    assert SECRET not in listed.text
    assert SECRET not in detail.text


def test_update_without_password_keeps_stored_password(tmp_path: Path) -> None:
    client, headers = _client(tmp_path)
    created: dict[str, object] = _create(client, headers)

    for password in (None, ""):
        updated = client.put(
            f"{API}/email-accounts/{created['id']}",
            json={"password": password, "remark": "vip"},
            headers=headers,
        )
        assert updated.status_code == 200
        assert updated.json()["has_imap_password"] is True
        assert _stored_password(client, headers) == SECRET


def test_update_with_new_password_replaces_it(tmp_path: Path) -> None:
    client, headers = _client(tmp_path)
    created: dict[str, object] = _create(client, headers)

    updated = client.put(
        f"{API}/email-accounts/{created['id']}",
        json={"password": "rotated-456"},
        headers=headers,
    )

    assert updated.status_code == 200
    assert "imap_password" not in updated.json()
    assert _stored_password(client, headers) == "rotated-456"
