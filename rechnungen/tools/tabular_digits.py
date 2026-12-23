"""Ordnet nur den Ziffern 0-9 die Tabellenziffern-Glyphen (.tf) zu, damit Beträge sauber untereinander stehen."""
import sys
from fontTools.ttLib import TTFont

src, dst = sys.argv[1], sys.argv[2]
font = TTFont(src)
names = set(font.getGlyphOrder())
for table in font['cmap'].tables:
    if not table.isUnicode():
        continue
    for cp in range(0x30, 0x3A):
        g = table.cmap.get(cp)
        if g and g + '.tf' in names:
            table.cmap[cp] = g + '.tf'
font.save(dst)
