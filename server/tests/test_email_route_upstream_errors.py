"""Mail-server failures on /emails/* answer 502 with a reason, never 500."""

import socket
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate

API: str = "/api/v1"
ADDRESS: str = "owner@example.com"


def _closed_port() -> int:
    probe: socket.socket = socket.socket()
    probe.bind(("127.0.0.1", 0))
    port: int = int(probe.getsockname()[1])
    probe.close()
    return port


@pytest.fixture
def client_headers(tmp_path: Path) -> tuple[TestClient, dict[str, str]]:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings), raise_server_exceptions=False)
    session: dict[str, str] = client.post(
        f"{API}/auth/login", json={"username": "admin", "password": "admin"}
    ).json()
    headers: dict[str, str] = {"Authorization": f"Bearer {session['access_token']}"}
    created = client.post(
        f"{API}/email-accounts",
        json={
            "provider": "imap",
            "primary_address": ADDRESS,
            "display_name": "Owner",
            "imap_host": "127.0.0.1",
            "imap_port": _closed_port(),
            "imap_password": "secret",
        },
        headers=headers,
    )
    assert created.status_code == 201
    return client, headers


@pytest.mark.parametrize(
    "path",
    [
        f"/emails/{ADDRESS}",
        f"/emails/{ADDRESS}/1",
        f"/emails/{ADDRESS}/extract-verification",
    ],
)
def test_unreachable_mail_server_returns_502_with_reason(
    client_headers: tuple[TestClient, dict[str, str]], path: str
) -> None:
    client, headers = client_headers

    response = client.get(f"{API}{path}", headers=headers)

    assert response.status_code == 502
    detail: str = response.json()["detail"]
    assert detail.startswith("邮件服务器请求失败: ")
    assert "refused" in detail.lower()
