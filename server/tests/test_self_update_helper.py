"""Self-update helper against a fake docker: pinned pull, :previous tag, health gate, rollback."""

from __future__ import annotations

import sqlite3
import subprocess
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

import pytest
from hx_email.config import Settings
from hx_email.database import SCHEMA_STEPS, migrate
from hx_email.server.schema_guard import NewerSchemaError, Step, run_chain
from hx_email.server.self_update import DockerConfig, SelfUpdateService
from hx_email.server.self_update.helper import (
    UpgradePlan,
    Upgrader,
    release_tag,
    split_image,
)

SERVER: str = "ghcr.io/hengxin666/hx-email-server"
WEB: str = "ghcr.io/hengxin666/hx-email-web"
REPOS: dict[str, str] = {"backend": SERVER, "frontend": WEB}


@dataclass
class Container:
    id: str
    ref: str
    image: str
    status: str = "running"
    health: str = "healthy"


def add_group(path: Path, name: str) -> None:
    with sqlite3.connect(path) as connection:
        connection.execute("INSERT INTO groups (user_id, name) VALUES (1, ?)", (name,))


def group_names(path: Path) -> list[str]:
    with sqlite3.connect(path) as connection:
        return [str(row[0]) for row in connection.execute("SELECT name FROM groups ORDER BY id")]


def user_version(path: Path) -> int:
    with sqlite3.connect(path) as connection:
        return int(connection.execute("PRAGMA user_version").fetchone()[0])


def add_nickname(connection: sqlite3.Connection) -> None:
    connection.execute("ALTER TABLE groups ADD COLUMN nickname TEXT NOT NULL DEFAULT ''")


class FakeDocker:
    """Just enough of docker + compose; starting an image runs that release's startup."""

    def __init__(self, releases: dict[str, Callable[[], bool]]) -> None:
        self.releases = releases
        self.tags: dict[str, str] = {f"{SERVER}:latest": "old-be", f"{WEB}:latest": "old-fe"}
        self.registry: dict[str, str] = {}
        self.containers: dict[str, Container] = {
            "backend": Container("c-be-0", f"{SERVER}:latest", "old-be"),
            "frontend": Container("c-fe-0", f"{WEB}:latest", "old-fe"),
        }
        self.calls: list[list[str]] = []
        self.serial = 0

    def __call__(
        self, args: Sequence[str], env: Mapping[str, str]
    ) -> subprocess.CompletedProcess[str]:
        argv: list[str] = list(args)
        self.calls.append(argv)
        if argv[1] == "compose":
            return self.compose(argv[6:], env.get("HX_EMAIL_IMAGE_TAG", "latest"))
        if argv[1] == "tag":
            self.tags[argv[3]] = self.tags.get(argv[2], argv[2])
            return self.done()
        if argv[1] == "inspect":
            box = next(c for c in self.containers.values() if c.id == argv[-1])
            if "Config.Image" in argv[3]:
                return self.done(f"{box.ref}|{box.image}")
            return self.done(f"{box.status}|{box.health}")
        raise AssertionError(argv)

    def compose(self, args: list[str], tag: str) -> subprocess.CompletedProcess[str]:
        if args[0] == "ps":
            return self.done(self.containers[args[2]].id)
        if args[0] == "pull":
            refs = [f"{repo}:{tag}" for repo in REPOS.values()]
            if any(ref not in self.registry for ref in refs):
                return self.done("", 1)
            self.tags.update({ref: self.registry[ref] for ref in refs})
            return self.done()
        if args[0] == "stop":
            for service in args[1:]:
                self.containers[service].status = "exited"
            return self.done()
        if args[0] == "up":
            for service, repo in REPOS.items():
                ref = f"{repo}:{tag}"
                self.serial += 1
                image = self.tags[ref]
                self.containers[service] = Container(f"c-{service}-{self.serial}", ref, image)
            healthy: bool = self.releases[self.containers["backend"].image]()
            self.containers["backend"].health = "healthy" if healthy else "unhealthy"
            return self.done()
        raise AssertionError(args)

    def done(self, out: str = "", code: int = 0) -> subprocess.CompletedProcess[str]:
        return subprocess.CompletedProcess([], code, out, "")


def make_world(tmp_path: Path, new_is_healthy: bool) -> tuple[Settings, FakeDocker, UpgradePlan]:
    settings = Settings(data_dir=tmp_path / "data")
    database: Path = migrate(settings)
    add_group(database, "before-upgrade")
    next_steps = (*SCHEMA_STEPS, Step(SCHEMA_STEPS[-1].version + 1, add_nickname))

    def start_old() -> bool:
        try:
            migrate(settings)
        except NewerSchemaError:
            return False
        return True

    def start_new() -> bool:
        run_chain(database, next_steps, settings.data_dir / "backups")
        add_group(database, "written-by-new")
        return new_is_healthy

    docker = FakeDocker({"old-be": start_old, "new-be": start_new})
    docker.registry = {f"{SERVER}:v2.0.0": "new-be", f"{WEB}:v2.0.0": "new-fe"}
    plan = UpgradePlan(
        target_tag="v2.0.0",
        compose_file="/compose/docker-compose.yml",
        project_dir="/compose",
        database=database,
        backups=settings.data_dir / "backups",
        status_file=settings.data_dir / "self_update_status.json",
        health_timeout=10,
        poll_seconds=1,
    )
    return settings, docker, plan


def fake_clock() -> tuple[Callable[[float], None], Callable[[], float]]:
    now: list[float] = [0.0]

    def sleep(seconds: float) -> None:
        now[0] += seconds

    return sleep, lambda: now[0]


def test_successful_upgrade_pins_release_and_keeps_previous(tmp_path: Path) -> None:
    _, docker, plan = make_world(tmp_path, new_is_healthy=True)
    sleep, clock = fake_clock()

    result = Upgrader(plan, docker, sleep, clock).upgrade()

    assert result.success and not result.rolled_back
    assert docker.containers["backend"].ref == f"{SERVER}:v2.0.0"
    assert docker.tags[f"{SERVER}:previous"] == "old-be"
    assert docker.tags[f"{WEB}:previous"] == "old-fe"
    assert docker.tags[f"{SERVER}:latest"] == "new-be"
    assert user_version(plan.database) == SCHEMA_STEPS[-1].version + 1
    snapshot = Path(result.snapshot)
    assert user_version(snapshot) == SCHEMA_STEPS[-1].version
    assert group_names(snapshot) == ["before-upgrade"]


def test_failed_pull_changes_nothing(tmp_path: Path) -> None:
    _, docker, plan = make_world(tmp_path, new_is_healthy=True)
    docker.registry = {}
    sleep, clock = fake_clock()

    result = Upgrader(plan, docker, sleep, clock).upgrade()

    assert not result.success and not result.rolled_back
    assert docker.containers["backend"].status == "running"
    assert docker.containers["backend"].image == "old-be"
    assert not any("stop" in call or "up" in call for call in docker.calls)
    assert not plan.backups.exists()


def test_unhealthy_release_rolls_back_image_and_data(tmp_path: Path) -> None:
    _, docker, plan = make_world(tmp_path, new_is_healthy=False)
    sleep, clock = fake_clock()

    result = Upgrader(plan, docker, sleep, clock).upgrade()

    assert not result.success and result.rolled_back
    assert "旧版已恢复运行" in result.message
    assert docker.containers["backend"].image == "old-be"
    assert docker.containers["backend"].health == "healthy"
    assert docker.containers["frontend"].image == "old-fe"
    assert docker.tags[f"{SERVER}:latest"] == "old-be"
    assert user_version(plan.database) == SCHEMA_STEPS[-1].version
    assert group_names(plan.database) == ["before-upgrade"]


def test_missing_backend_container_refuses_upgrade(tmp_path: Path) -> None:
    _, docker, plan = make_world(tmp_path, new_is_healthy=True)
    docker.containers["backend"].id = ""
    sleep, clock = fake_clock()

    result = Upgrader(plan, docker, sleep, clock).upgrade()

    assert not result.success and not result.rolled_back
    assert not any("pull" in call for call in docker.calls)


def test_release_tag_refuses_floating_tags() -> None:
    assert release_tag("v1.2.3") == "v1.2.3"
    assert release_tag("1.2.3") == "v1.2.3"
    for bad in ("", "latest", "v1.2", "1.2.3; rm -rf /"):
        with pytest.raises(ValueError):
            release_tag(bad)


def test_split_image_handles_registry_ports_and_digests() -> None:
    assert split_image(f"{SERVER}:v1.0.0") == (SERVER, "v1.0.0")
    assert split_image(SERVER) == (SERVER, "latest")
    assert split_image("localhost:5000/hx-email-server") == (
        "localhost:5000/hx-email-server",
        "latest",
    )
    assert split_image(f"{SERVER}:v1@sha256:abc") == (SERVER, "v1")


class ReadyRunner:
    def availability_reason(self) -> str:
        return ""


def test_apply_rejects_non_release_target(tmp_path: Path) -> None:
    config = DockerConfig(True, "/compose", "docker-compose.yml", f"{SERVER}:latest", 900)
    service = SelfUpdateService(config, tmp_path, ReadyRunner())  # type: ignore[arg-type]

    with pytest.raises(RuntimeError, match="latest"):
        service.apply("latest")
