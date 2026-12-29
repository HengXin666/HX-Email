#!/usr/bin/env bash
# 验证闭环 (uv 版): 给 Agent 明确 pass/fail 信号. Stop hook 复用本脚本.
set -euo pipefail
echo "==> [1/10] ruff check (含 PLC2401 中文命名拦截)"
uv run ruff check .
echo "==> [2/10] ruff format --check"
uv run ruff format --check .
echo "==> [3/10] type-check (mypy)"
(cd server && uv run mypy .)
echo "==> [4/10] arch-check (300行/文件数/_前缀/中文命名)"
uv run python scripts/check_arch.py server
echo "==> [5/10] react format/lint (biome)"
(cd web && npx @biomejs/biome check . --no-errors-on-unmatched)
echo "==> [6/10] web file size (<=500 行, 白名单只降不升)"
uv run python scripts/check_web_lines.py
echo "==> [7/10] react type-check (tsc)"
(cd web && npm run typecheck)
echo "==> [8/10] react dead-code (knip)"
(cd web && npx knip --no-progress)
echo "==> [9/10] deterministic tests (Vitest + pytest)"
npm test
echo "==> [10/10] browser S3 (Playwright + FastAPI + Vite preview)"
npm run test:e2e --prefix web
echo "ALL PASS"
