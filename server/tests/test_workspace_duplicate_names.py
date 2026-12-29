"""Duplicate group/tag names answer 409, never 500."""

from pathlib import Path

from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate

API: str = "/api/v1"


def _client(tmp_path: Path) -> tuple[TestClient, dict[str, str]]:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings), raise_server_exceptions=False)
    session: dict[str, str] = client.post(
        f"{API}/auth/login", json={"username": "admin", "password": "admin"}
    ).json()
    return client, {"Authorization": f"Bearer {session['access_token']}"}


def test_create_group_with_duplicate_name_returns_409(tmp_path: Path) -> None:
    client, headers = _client(tmp_path)
    body: dict[str, str] = {"name": "工作", "color": "#58a6ff"}
    assert client.post(f"{API}/groups", json=body, headers=headers).status_code == 201

    duplicate = client.post(f"{API}/groups", json=body, headers=headers)

    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "分组名称已存在"


def test_rename_group_to_existing_name_returns_409(tmp_path: Path) -> None:
    client, headers = _client(tmp_path)
    client.post(f"{API}/groups", json={"name": "甲", "color": "#58a6ff"}, headers=headers)
    second = client.post(f"{API}/groups", json={"name": "乙", "color": "#58a6ff"}, headers=headers)

    renamed = client.put(
        f"{API}/groups/{second.json()['id']}",
        json={"name": "甲", "color": "#58a6ff"},
        headers=headers,
    )

    assert renamed.status_code == 409
    assert renamed.json()["detail"] == "分组名称已存在"
    names: list[str] = [g["name"] for g in client.get(f"{API}/groups", headers=headers).json()]
    assert names == ["甲", "乙"]


def test_create_tag_with_duplicate_name_returns_409(tmp_path: Path) -> None:
    client, headers = _client(tmp_path)
    body: dict[str, str] = {"name": "常用", "color": "#58a6ff"}
    assert client.post(f"{API}/tags", json=body, headers=headers).status_code == 201

    duplicate = client.post(f"{API}/tags", json=body, headers=headers)

    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "标签名称已存在"
