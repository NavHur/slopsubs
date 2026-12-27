"""Cuts the site's two font files from Sofia Sans.

The inputs are files/sofia-sans-extra-condensed-latin-wght-normal.woff2 and
files/sofia-sans-condensed-latin-wght-normal.woff2, from the npm packages
@fontsource-variable/sofia-sans-extra-condensed and
@fontsource-variable/sofia-sans-condensed. It needs fonttools and brotli:

    python -I scripts/cut-font.py <extra-condensed.woff2> <condensed.woff2> src/fonts
"""

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

# What the page prints. src/styles.css lists the same characters as the fonts'
# unicode-range, so a character outside them comes from a system font.
CHARACTERS = [*range(0x20, 0x7F), *map(ord, "\u00a0·×÷–—‘’“”•…−")]


def cut(source, weight, target):
    """Keeps the page's characters at `weight`, one weight or a (low, high)."""
    font = instancer.instantiateVariableFont(TTFont(source), {"wght": weight})
    options = Options()
    options.layout_features = ["kern", "tnum"]
    options.hinting = False
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=CHARACTERS)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(target)


extra_condensed, condensed, folder = sys.argv[1:]
cut(extra_condensed, 1000, Path(folder) / "sofia-extra-condensed.woff2")
cut(condensed, (500, 800), Path(folder) / "sofia-condensed.woff2")
