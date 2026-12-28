"""IMAP host rejections name the mail server, not a proxy."""

import socket
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate

API: str = "/api/v1"
MISSING_HOST: str = "imap.missing.example"


@pytest.fixture
def client_headers(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> tuple[TestClient, dict[str, str]]:
    real: Callable[..., list[tuple[Any, ...]]] = socket.getaddrinfo

    def fake_getaddrinfo(host: object, *args: Any, **kwargs: Any) -> list[tuple[Any, ...]]:
        if host == MISSING_HOST:
            raise socket.gaierror(socket.EAI_NONAME, "Name or service not known")
        return real(host, *args, **kwargs)

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings))
    session: dict[str, str] = client.post(
        f"{API}/auth/login", json={"username": "admin", "password": "admin"}
    ).json()
    return client, {"Authorization": f"Bearer {session['access_token']}"}


def _create(client: TestClient, headers: dict[str, str], host: str) -> tuple[int, str]:
    response = client.post(
        f"{API}/email-accounts",
        json={
            "provider": "imap",
            "primary_address": "owner@example.com",
            "display_name": "Owner",
            "imap_host": host,
            "imap_password": "secret",
        },
        headers=headers,
    )
    return response.status_code, str(response.json().get("detail", ""))


@pytest.mark.parametrize("host", [MISSING_HOST, "169.254.169.254"])
def test_create_account_with_bad_imap_host_names_mail_server(
    client_headers: tuple[TestClient, dict[str, str]], host: str
) -> None:
    client, headers = client_headers

    status, detail = _create(client, headers, host)

    assert status == 422
    assert "邮件服务器" in detail
    assert "代理" not in detail


def test_update_account_with_bad_imap_host_names_mail_server(
    client_headers: tuple[TestClient, dict[str, str]],
) -> None:
    client, headers = client_headers
    status, _ = _create(client, headers, "8.8.8.8")
    assert status == 201
    account_id: int = client.get(f"{API}/email-accounts", headers=headers).json()["accounts"][0][
        "id"
    ]

    response = client.put(
        f"{API}/email-accounts/{account_id}", json={"imap_host": MISSING_HOST}, headers=headers
    )

    assert response.status_code == 422
    assert "邮件服务器" in response.json()["detail"]
    assert "代理" not in response.json()["detail"]
