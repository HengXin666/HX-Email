"""按 web 实际用字重生成 Noto Sans SC 子集 (web/src/assets/fonts/*.woff2).

用法:
  python scripts/subset_fonts.py          # 重生成 (源字体缓存于 ~/.cache/hx-email-fonts)
  python scripts/subset_fonts.py --check  # 只校验: 有用字缺字形则退出 1
用字 = web/src 非测试 ts/tsx/css + index.html 的非 ASCII 字符, 加上被引用的 @hx/ui 组件里的中文,
再加全部可打印 ASCII. 改了页面文案后重跑.
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT: Path = Path(__file__).resolve().parent.parent
WEB: Path = ROOT / "web"
FONT_DIR: Path = WEB / "src" / "assets" / "fonts"
HX_UI_DIR: Path = WEB / "node_modules" / "@hx" / "ui" / "dist" / "components" / "ui"
CACHE: Path = Path.home() / ".cache" / "hx-email-fonts" / "NotoSansSC-VF.ttf"
# google/fonts 固定提交, 保证可复现
SOURCE_URL: str = (
    "https://github.com/google/fonts/raw/2894aab31764f10f29c421bdfd2340d3b382d384/"
    "ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf"
)
SOURCE_SHA256: str = "a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da"
WEIGHTS: dict[str, int] = {"Regular": 400, "Medium": 500, "Bold": 700}
HX_UI_IMPORT: re.Pattern[str] = re.compile(r"@hx/ui/ui/([a-z0-9-]+)")
# 只要运行期文案, 去掉组件源码注释
JS_COMMENT: re.Pattern[str] = re.compile(r"/\*.*?\*/|^\s*//.*$", re.DOTALL | re.MULTILINE)
CJK: re.Pattern[str] = re.compile(r"[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]")


def source_files() -> list[Path]:
    files: list[Path] = [WEB / "index.html"]
    for path in sorted((WEB / "src").rglob("*")):
        if path.suffix in {".ts", ".tsx", ".css"} and ".test." not in path.name:
            files.append(path)
    return files


def used_chars() -> set[int]:
    chars: set[int] = set(range(0x20, 0x7F))
    modules: set[str] = set()
    for path in source_files():
        text: str = path.read_text(encoding="utf-8")
        chars |= {ord(ch) for ch in text if ord(ch) > 0x7F and ch.isprintable()}
        modules |= set(HX_UI_IMPORT.findall(text))
    for name in sorted(modules):
        module: Path = HX_UI_DIR / f"{name}.js"
        if module.exists():
            code: str = JS_COMMENT.sub("", module.read_text(encoding="utf-8"))
            chars |= {ord(ch) for ch in CJK.findall(code)}
    return chars


def missing(chars: set[int]) -> dict[str, list[int]]:
    result: dict[str, list[int]] = {}
    for name in WEIGHTS:
        cmap: dict[int, str] = TTFont(FONT_DIR / f"NotoSansSC-{name}.woff2").getBestCmap()
        result[name] = sorted(c for c in chars if CJK.match(chr(c)) and c not in cmap)
    return result


def load_source() -> TTFont:
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        print(f"download {SOURCE_URL}")
        urllib.request.urlretrieve(SOURCE_URL, CACHE)
    if hashlib.sha256(CACHE.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise SystemExit(f"sha256 mismatch: {CACHE}")
    return TTFont(CACHE)


def build(chars: set[int]) -> None:
    options: subset.Options = subset.Options()
    options.flavor = "woff2"
    options.hinting = False
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6]
    options.layout_features = ["kern", "palt", "locl", "liga", "ccmp"]
    for name, weight in WEIGHTS.items():
        font: TTFont = load_source()
        # 先裁字再定字重, 快一个数量级
        subsetter: subset.Subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=chars)
        subsetter.subset(font)
        static: TTFont = instancer.instantiateVariableFont(font, {"wght": weight})
        static.flavor = "woff2"
        out: Path = FONT_DIR / f"NotoSansSC-{name}.woff2"
        static.save(out)
        print(f"{out.relative_to(ROOT)} {out.stat().st_size} B")


def main() -> int:
    """重生成或校验字体子集.
    .agents/notes/implemented/architecture/2026-12-29-web-cjk-font-subset.md
    """
    parser: argparse.ArgumentParser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args: argparse.Namespace = parser.parse_args()
    chars: set[int] = used_chars()
    if not args.check:
        build(chars)
    gaps: dict[str, list[int]] = missing(chars)
    bad: bool = False
    for name, codes in gaps.items():
        if codes:
            bad = True
            print(f"{name}: missing {len(codes)}: {''.join(map(chr, codes[:40]))}")
    print(f"used {len(chars)} chars; {'FAIL' if bad else 'ok'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
