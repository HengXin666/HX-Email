"""Stored-message and audit-log lists reject unbounded limit/offset."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate

API: str = "/api/v1"


@pytest.fixture
def client_headers(tmp_path: Path) -> tuple[TestClient, dict[str, str]]:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings))
    session: dict[str, str] = client.post(
        f"{API}/auth/login", json={"username": "admin", "password": "admin"}
    ).json()
    return client, {"Authorization": f"Bearer {session['access_token']}"}


def _usable_email_id(client: TestClient, headers: dict[str, str]) -> int:
    created = client.post(
        f"{API}/email-accounts",
        json={
            "provider": "imap",
            "primary_address": "owner@example.com",
            "display_name": "Owner",
            "imap_host": "8.8.8.8",
            "imap_password": "secret",
        },
        headers=headers,
    )
    assert created.status_code == 201
    return int(created.json()["primary_usable_email"]["id"])


@pytest.mark.parametrize("query", ["limit=-1", "limit=0", "limit=1000000", "offset=-1"])
def test_stored_messages_reject_out_of_range_paging(
    client_headers: tuple[TestClient, dict[str, str]], query: str
) -> None:
    client, headers = client_headers
    email_id: int = _usable_email_id(client, headers)

    response = client.get(f"{API}/usable-emails/{email_id}/messages?{query}", headers=headers)

    assert response.status_code == 422


@pytest.mark.parametrize("query", ["limit=-1", "limit=0", "limit=1000000", "offset=-1"])
def test_audit_logs_reject_out_of_range_paging(
    client_headers: tuple[TestClient, dict[str, str]], query: str
) -> None:
    client, headers = client_headers

    response = client.get(f"{API}/audit-logs?{query}", headers=headers)

    assert response.status_code == 422


def test_in_range_paging_still_works(client_headers: tuple[TestClient, dict[str, str]]) -> None:
    client, headers = client_headers
    email_id: int = _usable_email_id(client, headers)

    messages = client.get(
        f"{API}/usable-emails/{email_id}/messages?limit=200&offset=0", headers=headers
    )
    logs = client.get(f"{API}/audit-logs?limit=200&offset=0", headers=headers)

    assert messages.status_code == 200
    assert messages.json()["total"] == 0
    assert logs.status_code == 200
