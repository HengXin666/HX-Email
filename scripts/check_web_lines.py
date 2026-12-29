"""web/src 单文件行数门禁: ts/tsx/css <= 500 行; 超限存量走只降不升的白名单.

用法: python scripts/check_web_lines.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT: Path = Path(__file__).resolve().parent.parent
SRC: Path = ROOT / "web" / "src"
ALLOWLIST: Path = ROOT / "scripts" / "web_lines_allowlist.txt"
MAX_LINES: int = 500
SUFFIXES: frozenset[str] = frozenset({".ts", ".tsx", ".css"})


def load_allowlist(path: Path) -> dict[str, int]:
    """白名单每行 `<行数> <相对仓库根路径>`, # 开头为注释.
    .agents/notes/implemented/process/2026-12-29-web-file-line-ratchet.md
    """
    allowed: dict[str, int] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line: str = raw.strip()
        if not line or line.startswith("#"):
            continue
        count, rel = line.split(maxsplit=1)
        allowed[rel] = int(count)
    return allowed


def count_lines(path: Path) -> int:
    with path.open("rb") as handle:
        return sum(1 for _ in handle)


def find_problems(allowed: dict[str, int]) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    for path in sorted(SRC.rglob("*")):
        if path.suffix not in SUFFIXES or not path.is_file():
            continue
        rel: str = path.relative_to(ROOT).as_posix()
        lines: int = count_lines(path)
        limit: int | None = allowed.get(rel)
        if limit is None:
            if lines > MAX_LINES:
                problems.append(f"{rel}: {lines} lines > {MAX_LINES}, split it")
            continue
        seen.add(rel)
        if lines > limit:
            problems.append(f"{rel}: {lines} lines > allowlisted {limit}, it may only shrink")
        elif lines <= MAX_LINES:
            problems.append(f"{rel}: now {lines} lines, remove it from the allowlist")
        elif lines < limit:
            problems.append(f"{rel}: now {lines} lines, lower its allowlist entry to {lines}")
    problems.extend(
        f"{rel}: listed in the allowlist but missing, remove it"
        for rel in sorted(set(allowed) - seen)
    )
    return problems


def main() -> int:
    problems: list[str] = find_problems(load_allowlist(ALLOWLIST))
    for problem in problems:
        print(problem, file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
