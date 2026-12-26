"""Cuts the site's font file from Anybody's.

The input is files/anybody-latin-standard-normal.woff2 from the npm package
@fontsource-variable/anybody. It needs fonttools and brotli:

    python -I scripts/cut-font.py <input.woff2> src/fonts/anybody-basic.woff2
"""

import sys

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.hvar import add_HVAR

# What the page prints. src/styles.css lists the same characters as the font's
# unicode-range, so a character outside them comes from a system font.
CHARACTERS = [*range(0x20, 0x7F), *map(ord, "\u00a0·×÷–—‘’“”•…−")]

# Anybody draws these about half as large as its letters, so in a list "Pro+"
# reads as "Pro" and a starred price as a plain one. Each grows from its first
# height, in font units, and sits at its second: the signs in the middle of the
# letters, and the star where it was.
SIGN_SCALE = 1.7
SIGN_HEIGHTS = {
    "+": (480, 640),
    "−": (480, 640),
    "=": (480, 640),
    "÷": (480, 640),
    "*": (1533, 1533),
}


def enlarge(font, name, grows_from, sits_at):
    """Redraws one glyph larger, at every weight and width."""
    glyph = font["glyf"][name]
    glyph.coordinates.scale((SIGN_SCALE, SIGN_SCALE))
    glyph.coordinates.translate((0, sits_at - SIGN_SCALE * grows_from))
    glyph.coordinates.toInt()
    glyph.recalcBounds(font["glyf"])
    advance, _ = font["hmtx"][name]
    font["hmtx"][name] = (round(advance * SIGN_SCALE), glyph.xMin)
    for variation in font["gvar"].variations[name]:
        variation.scaleDeltas(SIGN_SCALE)
        variation.roundDeltas()


source, target = sys.argv[1:]
font = TTFont(source)

for sign, heights in SIGN_HEIGHTS.items():
    enlarge(font, font.getBestCmap()[ord(sign)], *heights)
# The advances at other weights and widths, read again from the new outlines.
del font["HVAR"]
add_HVAR(font)

# Anybody's own "×" is a third as wide as its "x", so "12×" reads as "12".
for table in font["cmap"].tables:
    if ord("×") in table.cmap:
        table.cmap[ord("×")] = table.cmap[ord("x")]

options = Options()
options.layout_features = ["tnum"]
options.hinting = False
subsetter = Subsetter(options)
subsetter.populate(unicodes=CHARACTERS)
subsetter.subset(font)
font.flavor = "woff2"
font.save(target)
