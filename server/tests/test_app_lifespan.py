"""App start/stop runs through lifespan, without deprecated on_event hooks."""

import threading
import warnings
from pathlib import Path

from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings

POLLER_THREAD: str = "mail-poller"


def _poller_alive() -> bool:
    return any(t.name == POLLER_THREAD and t.is_alive() for t in threading.enumerate())


def test_create_app_emits_no_on_event_deprecation(tmp_path: Path) -> None:
    settings: Settings = Settings(data_dir=tmp_path)

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        create_app(settings)

    messages: list[str] = [str(w.message) for w in caught]
    assert not [m for m in messages if "on_event is deprecated" in m]


def test_lifespan_migrates_starts_and_stops_poller(tmp_path: Path) -> None:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")

    with TestClient(create_app(settings)) as client:
        login = client.post("/api/v1/auth/login", json={"username": "admin", "password": "admin"})
        assert login.status_code == 200
        assert _poller_alive()

    assert not _poller_alive()
