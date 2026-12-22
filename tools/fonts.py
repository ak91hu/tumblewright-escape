"""Cuts the typefaces of the interface down to the characters and weights that it uses.

python tools/fonts.py <folder>   the folder holds the original files of the packages below (see SOURCES)
Needs: pip install fonttools brotli
"""
import io
import os
import shutil
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'packages', 'hud', 'fonts')
# Basic Latin, the accents of names, typographic punctuation, degree, multiplication sign, middle dot, arrow, minus.
TEXT = 'U+0020-007E,U+00A0,U+00B0,U+00B7,U+00D7,U+00C0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+201E,U+2022,U+2026,U+2192,U+2212'
# What Hungarian needs besides: a small file of its own for every typeface, which browsers load only for these characters.
MORE = 'U+0150,U+0151,U+0170,U+0171'
SOURCES = [  # package, file, name of the result, range of the weight axis, licence
    ('@fontsource/instrument-serif', 'instrument-serif-latin-400-normal.woff2', 'instrument-serif.woff2', None),
    ('@fontsource/instrument-serif', 'instrument-serif-latin-400-italic.woff2', 'instrument-serif-italic.woff2', None),
    ('@fontsource/barlow-condensed', 'barlow-condensed-latin-600-normal.woff2', 'barlow-condensed-600.woff2', None),
    ('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2', 'inter.woff2', (300, 700)),
]


def main(folder):
    os.makedirs(OUT, exist_ok=True)
    total = 0
    more = [(package, file.replace('-latin-', '-latin-ext-'), name.replace('.woff2', '-hu.woff2'), weights, MORE) for package, file, name, weights in SOURCES]
    for package, file, name, weights, text in [(*source, TEXT) for source in SOURCES] + more:
        base = os.path.join(folder, *package.split('/'))
        font = TTFont(os.path.join(base, 'files', file))
        if weights:
            font = instancer.instantiateVariableFont(font, {'wght': weights})
            # The subsetter needs complete variation tables, which exist only after writing the file once.
            whole = io.BytesIO()
            font.save(whole)
            whole.seek(0)
            font = TTFont(whole)
        options = subset.Options()
        options.flavor = 'woff2'
        options.layout_features = ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'tnum']
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # keeps the copyright and the licence inside of the file
        options.hinting = False
        cut = subset.Subsetter(options)
        cut.populate(unicodes=subset.parse_unicodes(text.replace('U+', '')))
        cut.subset(font)
        path = os.path.join(OUT, name)
        subset.save_font(font, path, options)
        shutil.copy(os.path.join(base, 'LICENSE'), os.path.join(OUT, f"LICENSE-{package.split('/')[1]}.txt"))
        total += os.path.getsize(path)
        print(name, os.path.getsize(path))
    print('total', total)


if __name__ == '__main__':
    main(sys.argv[1])
