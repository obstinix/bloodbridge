"""Blender reads .ttf files only, so this unpacks the site's own fonts for it: python tools/blender/fonts.py"""
from pathlib import Path

from fontTools.ttLib import TTFont

here = Path(__file__).resolve().parent
packs = here.parents[1] / "frontend" / "node_modules"
(here / "fonts").mkdir(exist_ok=True)
for name, path in {"instrument-serif": "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", "bricolage": "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2"}.items():
    font = TTFont(packs / path)
    font.flavor = None
    font.save(here / "fonts" / f"{name}.ttf")
