#!/usr/bin/env python3
# Self-contained: git history of one repo -> animated progress card (commits, PRs, net lines over time)
import argparse
import base64
import fnmatch
import json
import re
import subprocess
import time
from datetime import UTC, datetime
from xml.sax.saxutils import escape

PAL = {
    "bg": "#0d1117",
    "card": "#161b22",
    "line": "#30363d",
    "fg": "#e6edf3",
    "mute": "#8b949e",
    "a1": "#ff88ff",
    "a2": "#bc8cff",
    "a3": "#58c4ff",
}
SANS = '-apple-system,"Segoe UI","PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif'
BOTS = re.compile(r"\[bot\]|github-actions|noreply@github.com$")
PR_REF = re.compile(r"\(#(\d+)\)\s*$|^Merge pull request #(\d+) ")
W, H = 1200, 360


def read_history(repo, excludes):
    fmt = "--format=@@%H%x09%at%x09%ae%x09%an%x09%s"
    raw = subprocess.run(["git", "-C", repo, "log", "--reverse", "--numstat", fmt], capture_output=True, text=True, check=True).stdout
    commits = []
    for line in raw.splitlines():
        if line.startswith("@@"):
            _sha, ts, email, name, subject = line[2:].split("\t", 4)
            commits.append({"ts": int(ts), "email": email, "name": name, "subject": subject, "add": 0, "del": 0})
        elif line.strip() and commits:
            add, dele, path = line.split("\t", 2)
            if add == "-" or any(fnmatch.fnmatch(path, g) for g in excludes):
                continue
            commits[-1]["add"] += int(add)
            commits[-1]["del"] += int(dele)
    return [c for c in commits if not BOTS.search(c["email"])]


def summarize(commits, now):
    prs = {m.group(1) or m.group(2) for c in commits if (m := PR_REF.search(c["subject"]))}
    days = {time.strftime("%Y-%m-%d", time.gmtime(c["ts"])) for c in commits}
    net = sum(c["add"] - c["del"] for c in commits)
    return {
        "commits": len(commits),
        "prs": len(prs),
        "net_lines": net,
        "added": sum(c["add"] for c in commits),
        "active_days": len(days),
        "authors": len({c["name"] for c in commits}),
        "first": commits[0]["ts"] if commits else now,
        "now": now,
    }


def series(commits, first, now, bins):
    span = max(now - first, 86400)
    counts, net, acc = [0] * bins, [], 0
    for c in commits:
        counts[min(bins - 1, int((c["ts"] - first) / span * bins))] += 1
    points = []
    for c in commits:
        acc += c["add"] - c["del"]
        points.append(((c["ts"] - first) / span, acc))
    net = [(0.0, 0)] + points + [(1.0, acc)]
    return counts, net


def human(n):
    sign = "-" if n < 0 else ""
    n = abs(n)
    if n >= 10000:
        return f"{sign}{n / 1000:.1f}k".replace(".0k", "k")
    return f"{sign}{n:,}"


def chart(counts, net, pal, x0, y0, w, h):
    top = max(1, max(v for _, v in net))
    pts = [(x0 + t * w, y0 + h - max(0, v) / top * (h - 30)) for t, v in net]
    line = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    area = line + f" L{x0 + w} {y0 + h} L{x0} {y0 + h} Z"
    bw, cmax = w / len(counts), max(counts) or 1
    bars = "".join(
        f'<rect class="bar" x="{x0 + i * bw + 2:.1f}" y="{y0 + h - c / cmax * 70:.1f}" width="{max(2, bw - 4):.1f}" '
        f'height="{c / cmax * 70:.1f}" rx="2" fill="{pal["a3"]}" fill-opacity=".55" style="animation-delay:{0.3 + i * 0.02:.2f}s"/>'
        for i, c in enumerate(counts)
        if c
    )
    ex, ey = pts[-1]
    grid = "".join(
        f'<path d="M{x0} {y0 + h - k * (h - 30) / 3:.0f}H{x0 + w}" stroke="{pal["line"]}" stroke-dasharray="2 6"/>' for k in range(4)
    )
    return (
        f'{grid}<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{pal["a1"]}" stop-opacity=".35"/>'
        f'<stop offset="1" stop-color="{pal["a1"]}" stop-opacity="0"/></linearGradient></defs>{bars}'
        f'<path d="{area}" fill="url(#area)" class="fadein"/><path class="draw" d="{line}" pathLength="1000" fill="none" '
        f'stroke="{pal["a1"]}" stroke-width="3" stroke-linejoin="round"/>'
        f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="12" fill="{pal["a1"]}" class="ping" style="transform-origin:{ex:.1f}px {ey:.1f}px"/>'
        f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="5.5" fill="{pal["a1"]}"/>'
    )


def render(summary, counts, net, pal, labels, sticker):
    tiles = [
        (human(summary["commits"]), labels["commits"], pal["a1"]),
        (human(summary["prs"]), labels["prs"], pal["a2"]),
        (human(summary["net_lines"]), labels["net"], pal["a3"]),
        (human(summary["active_days"]), labels["days"], pal["fg"]),
    ]
    cells = "".join(
        f'<g class="rise" style="animation-delay:{0.1 + i * 0.12:.2f}s"><rect x="{28 + (i % 2) * 160}" y="{92 + (i // 2) * 120}" width="148" height="106" rx="14" '
        f'fill="{pal["card"]}" stroke="{pal["line"]}"/><text x="{44 + (i % 2) * 160}" y="{146 + (i // 2) * 120}" font-size="32" font-weight="800" '
        f'style="fill:{c}">{escape(v)}</text><text x="{44 + (i % 2) * 160}" y="{176 + (i // 2) * 120}" font-size="14" style="fill:{pal["mute"]}">{escape(t)}</text></g>'
        for i, (v, t, c) in enumerate(tiles)
    )
    first = datetime.fromtimestamp(summary["first"], UTC).strftime("%Y-%m-%d")
    stamp = datetime.fromtimestamp(summary["now"], UTC).strftime("%Y-%m-%d")
    sub = labels["sub"].format(first=first, now=stamp, authors=summary["authors"])
    cx = 380
    cw = W - cx - (190 if sticker else 40)
    pic = ""
    if sticker:
        with open(sticker, "rb") as fh:
            uri = "data:image/png;base64," + base64.b64encode(fh.read()).decode()
        pic = f'<g class="bob"><image href="{uri}" x="{W - 186}" y="{H - 196}" width="170" height="170"/></g>'
    css = (
        f"text{{font-family:{SANS};fill:{pal['fg']}}}"
        ".rise{animation:rise .9s cubic-bezier(.2,.8,.2,1) both}@keyframes rise{from{opacity:0;transform:translateY(14px)}}"
        ".draw{stroke-dasharray:1000;animation:draw 2.4s ease-out both}@keyframes draw{from{stroke-dashoffset:1000}}"
        ".fadein{animation:fadein 2.4s ease-out both}@keyframes fadein{from{opacity:0}}"
        ".bar{transform-box:fill-box;transform-origin:bottom;animation:grow .8s ease-out both}@keyframes grow{from{transform:scaleY(0)}}"
        ".ping{animation:ping 2s ease-out infinite}@keyframes ping{from{transform:scale(.4);opacity:.7}to{transform:scale(1.8);opacity:0}}"
        ".bob{animation:bob 3.2s ease-in-out infinite}@keyframes bob{50%{transform:translateY(-6px)}}"
        "@media (prefers-reduced-motion:reduce){*{animation:none!important}.ping{opacity:0}}"
    )
    body = (
        f'<rect width="{W}" height="{H}" fill="{pal["bg"]}"/>'
        f'<text x="28" y="52" font-size="24" font-weight="800">{escape(labels["title"])}</text>'
        f'<text x="28" y="76" font-size="14" style="fill:{pal["mute"]}">{escape(sub)}</text>{cells}'
        f'<text x="{cx}" y="76" font-size="14" style="fill:{pal["mute"]}">{escape(labels["chart"])}</text>'
        f"{chart(counts, net, pal, cx, 92, cw, H - 120)}{pic}"
    )
    label = f"{labels['title']}: {summary['commits']} commits, {summary['prs']} PRs"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{escape(label)}">'
        f'<title>{escape(label)}</title><style>{css}</style><defs><clipPath id="frame"><rect width="{W}" height="{H}" rx="24"/></clipPath></defs>'
        f'<g clip-path="url(#frame)">{body}</g><rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="24" fill="none" stroke="{pal["line"]}"/></svg>'
    )


LABELS = {
    "title": "项目进展",
    "sub": "自 {first} 起 · {authors} 位作者 · 更新于 {now}",
    "chart": "净代码行 (折线) 与提交频率 (柱)",
    "commits": "提交",
    "prs": "合入的 PR",
    "net": "净增代码行",
    "days": "活跃天数",
}


def main():
    ap = argparse.ArgumentParser(description="Render docs/assets/stats.svg from git history")
    ap.add_argument("--repo", default=".")
    ap.add_argument("--out", default="docs/assets/stats.svg")
    ap.add_argument("--config", help="showcase.json; uses its palette, stats.exclude, stats.labels, stats.sticker")
    ap.add_argument("--exclude", action="append", default=[], help="glob of paths whose lines are not counted")
    ap.add_argument("--sticker", help="png drawn at the bottom right")
    ap.add_argument("--bins", type=int, default=40)
    ap.add_argument("--json", action="store_true", help="also print the summary as json")
    args = ap.parse_args()
    pal, labels, excludes, sticker = dict(PAL), dict(LABELS), list(args.exclude), args.sticker
    if args.config:
        with open(args.config, encoding="utf-8") as fh:
            spec = json.load(fh)
        pal.update(spec.get("palette", {}))
        st = spec.get("stats", {})
        labels.update(st.get("labels", {}))
        excludes += st.get("exclude", [])
        sticker = sticker or st.get("sticker")
    commits = read_history(args.repo, excludes)
    if not commits:
        raise SystemExit("no commits found")
    now = int(time.time())
    summary = summarize(commits, now)
    counts, net = series(commits, summary["first"], now, args.bins)
    with open(args.out, "w", encoding="utf-8") as fh:
        fh.write(render(summary, counts, net, pal, labels, sticker))
    if args.json:
        print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
