"""Pinned, gated self-update that runs inside the detached helper container."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path

from hx_email.server.schema_guard import restore_snapshot, snapshot_file

TAG_ENV: str = "HX_EMAIL_IMAGE_TAG"
PREVIOUS_TAG: str = "previous"
BACKEND: str = "backend"
SERVICES: tuple[str, ...] = (BACKEND, "frontend")
RELEASE_PATTERN: re.Pattern[str] = re.compile(r"^v?(\d+\.\d+\.\d+)$")

Run = Callable[[Sequence[str], Mapping[str, str]], subprocess.CompletedProcess[str]]


def release_tag(version: str) -> str:
    """Map a release name like 1.2.3 or v1.2.3 to its image tag; refuse anything else."""
    match = RELEASE_PATTERN.match(version.strip())
    if match is None:
        raise ValueError(f"目标版本必须是发布号 (如 v1.2.3), 收到 {version!r}; 不再拉取 latest")
    return f"v{match.group(1)}"


def split_image(reference: str) -> tuple[str, str]:
    """Return (repository, tag) of an image reference; a bare repository means latest."""
    name: str = reference.split("@", 1)[0]
    head, _, tail = name.rpartition(":")
    if head and "/" not in tail:
        return head, tail
    return name, "latest"


@dataclass(frozen=True)
class UpgradePlan:
    target_tag: str
    compose_file: str
    project_dir: str
    database: Path
    backups: Path
    status_file: Path
    health_timeout: float = 300.0
    poll_seconds: float = 3.0


@dataclass
class UpgradeResult:
    success: bool
    rolled_back: bool
    message: str
    version: str
    previous: str
    snapshot: str = ""
    log: list[str] = field(default_factory=list)


class Upgrader:
    """Drives docker through an injected runner so every branch is testable."""

    def __init__(
        self,
        plan: UpgradePlan,
        run: Run,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._plan = plan
        self._run = run
        self._sleep = sleep
        self._clock = clock
        self._log: list[str] = []

    # Pull the exact release, tag running images :previous, stop and snapshot, start,
    # gate on health; on failure restore the snapshot and start the previous images
    # Decision: .agents/notes/implemented/architecture/2027-01-01-self-update-pinned-rollback.md
    def upgrade(self) -> UpgradeResult:
        target: str = self._plan.target_tag
        images: dict[str, tuple[str, str]] = {svc: self._running_image(svc) for svc in SERVICES}
        old_tag: str = split_image(images[BACKEND][0])[1]
        result = UpgradeResult(False, False, "", target, old_tag, log=self._log)
        if not images[BACKEND][1]:
            result.message = "找不到正在运行的后端容器, 无法记录上一版, 未升级"
            return result
        if not self._compose(["pull"], target):
            result.message = f"拉取 {target} 失败, 旧版保持运行"
            return result
        for repository, image_id in self._repositories(images):
            self._docker(["tag", image_id, f"{repository}:{PREVIOUS_TAG}"])
        if not self._compose(["stop", BACKEND], old_tag):
            result.message = "停止后端失败, 未升级, 旧版保持运行"
            return result
        snapshot: Path | None = None
        if self._plan.database.exists():
            snapshot = snapshot_file(
                self._plan.database, self._plan.backups, "pre-update", f"{old_tag}-to-{target}"
            )
            result.snapshot = str(snapshot)
        if self._compose(["up", "-d", "--remove-orphans"], target) and self._healthy():
            if old_tag == "latest":
                for repository, _ in self._repositories(images):
                    self._docker(["tag", f"{repository}:{target}", f"{repository}:latest"])
            result.success = True
            result.message = f"已更新到 {target}, 健康检查通过; 上一版保留为 :{PREVIOUS_TAG}"
            return result
        return self._rollback(result, images, snapshot)

    def _rollback(
        self,
        result: UpgradeResult,
        images: dict[str, tuple[str, str]],
        snapshot: Path | None,
    ) -> UpgradeResult:
        old_tag: str = result.previous
        self._compose(["stop", *SERVICES], old_tag)
        if snapshot is not None:
            restore_snapshot(snapshot, self._plan.database)
        for repository, _ in self._repositories(images):
            self._docker(["tag", f"{repository}:{PREVIOUS_TAG}", f"{repository}:{old_tag}"])
        restarted: bool = self._compose(["up", "-d", "--remove-orphans"], old_tag)
        result.rolled_back = True
        healthy: bool = restarted and self._healthy()
        state: str = "旧版已恢复运行" if healthy else "旧版未通过健康检查, 需要人工处理"
        result.message = (
            f"{result.version} 未通过健康检查, 已恢复升级前的数据库快照并切回 {old_tag}; {state}"
        )
        return result

    def _repositories(self, images: dict[str, tuple[str, str]]) -> list[tuple[str, str]]:
        return [(split_image(ref)[0], image_id) for ref, image_id in images.values() if image_id]

    def _running_image(self, service: str) -> tuple[str, str]:
        container: str = self._container(service)
        if not container:
            return "", ""
        probe = self._docker(["inspect", "--format", "{{.Config.Image}}|{{.Image}}", container])
        reference, _, image_id = probe.stdout.strip().partition("|")
        return reference, image_id

    def _container(self, service: str) -> str:
        return self._compose_output(["ps", "-q", service]).strip()

    def _healthy(self) -> bool:
        deadline: float = self._clock() + self._plan.health_timeout
        while self._clock() < deadline:
            container: str = self._container(BACKEND)
            state: str = ""
            if container:
                fmt = "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}"
                state = self._docker(["inspect", "--format", fmt, container]).stdout.strip()
            status, _, health = state.partition("|")
            if status in ("exited", "dead") or health == "unhealthy":
                self._log.append(f"backend {status} {health}")
                return False
            if status == "running" and health == "healthy":
                return True
            self._sleep(self._plan.poll_seconds)
        self._log.append("health check timed out")
        return False

    def _compose(self, args: list[str], tag: str) -> bool:
        return self._call(self._compose_args(args), {TAG_ENV: tag}).returncode == 0

    def _compose_output(self, args: list[str]) -> str:
        return self._call(self._compose_args(args), {}).stdout

    def _compose_args(self, args: list[str]) -> list[str]:
        plan = self._plan
        compose = ["docker", "compose", "-f", plan.compose_file]
        return [*compose, "--project-directory", plan.project_dir, *args]

    def _docker(self, args: list[str]) -> subprocess.CompletedProcess[str]:
        return self._call(["docker", *args], {})

    def _call(self, args: list[str], env: Mapping[str, str]) -> subprocess.CompletedProcess[str]:
        completed = self._run(args, env)
        self._log.append(f"$ {' '.join(args)} -> {completed.returncode}")
        if completed.returncode != 0:
            self._log.append((completed.stderr or completed.stdout or "").strip()[-500:])
        return completed


def run_subprocess(args: Sequence[str], env: Mapping[str, str]) -> subprocess.CompletedProcess[str]:
    merged: dict[str, str] = {**os.environ, **env}
    return subprocess.run(list(args), capture_output=True, text=True, env=merged, check=False)


def write_status(path: Path, result: UpgradeResult) -> None:
    payload: dict[str, object] = {
        "success": result.success,
        "rolled_back": result.rolled_back,
        "version": result.version,
        "previous": result.previous,
        "snapshot": result.snapshot,
        "message": result.message,
        "finished_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    staged: Path = path.with_name(path.name + ".tmp")
    staged.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    os.replace(staged, path)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="hx-email-self-update")
    parser.add_argument("--target", required=True)
    parser.add_argument("--compose-file", required=True)
    parser.add_argument("--project-dir", required=True)
    parser.add_argument("--database", required=True, type=Path)
    parser.add_argument("--status-file", required=True, type=Path)
    parser.add_argument("--health-timeout", type=float, default=300.0)
    args = parser.parse_args(argv)
    plan = UpgradePlan(
        target_tag=release_tag(args.target),
        compose_file=args.compose_file,
        project_dir=args.project_dir,
        database=args.database,
        backups=args.database.parent / "backups",
        status_file=args.status_file,
        health_timeout=args.health_timeout,
    )
    result: UpgradeResult = Upgrader(plan, run_subprocess).upgrade()
    write_status(plan.status_file, result)
    print("\n".join(result.log))
    print(result.message)
    return 0 if result.success else 1


if __name__ == "__main__":
    raise SystemExit(main())
