#!/bin/bash
# Erzeugt js/assets.js (eingebettete Schrift + Farbprofil für PDF/A).
# Benötigt: Python 3 mit fonttools und Pillow; Inter als TTF (z. B. npm @expo-google-fonts/inter).
# Aufruf: tools/build_assets.sh <Inter_400Regular.ttf> <Inter_600SemiBold.ttf> <Caladea-Regular.ttf> <Caladea-Bold.ttf>
# (Caladea: SIL OFL 1.1, z. B. Debian-Paket fonts-crosextra-caladea oder github.com/huertatipografica/Caladea)
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
UNICODES="U+0020-007E,U+00A0-024F,U+0259,U+02C6-02DD,U+1E00-1EFF,U+2010-2027,U+2030,U+2032,U+2033,U+2039,U+203A,U+2044,U+20AC,U+2116,U+2122,U+2190-2193,U+2212,U+2215,U+2264,U+2265,U+2713"
for pair in "regular:$1" "semibold:$2" "serif:$3" "serifbold:$4"; do
  name=${pair%%:*}; src=${pair#*:}
  python3 tools/tabular_digits.py "$src" "$tmp/$name-tnum.ttf"   # Tabellenziffern für saubere Beträge
  pyftsubset "$tmp/$name-tnum.ttf" --output-file="$tmp/$name.ttf" --unicodes="$UNICODES" \
    --layout-features='' --no-hinting --name-IDs='*' --name-languages='*' --glyph-names --notdef-outline
done
python3 tools/make_icc.py "$tmp/srgb.icc" >/dev/null
{
  echo "'use strict';"
  echo "/* Automatisch erzeugt von tools/build_assets.sh – nicht von Hand ändern."
  echo " * Schriften: Inter (c) The Inter Project Authors und Caladea (c) The Caladea Project Authors,"
  echo " * beide SIL Open Font License 1.1 (siehe vendor/LICENSES.md)."
  echo " * Farbprofil: sRGB IEC61966-2.1 (ICC v2), erzeugt von tools/make_icc.py. */"
  echo "(function (RA) {"
  echo "  RA.assets = {"
  echo "    fontRegular: '$(base64 -w0 "$tmp/regular.ttf")',"
  echo "    fontSemiBold: '$(base64 -w0 "$tmp/semibold.ttf")',"
  echo "    fontSerifRegular: '$(base64 -w0 "$tmp/serif.ttf")',"
  echo "    fontSerifBold: '$(base64 -w0 "$tmp/serifbold.ttf")',"
  echo "    iccSRGB: '$(base64 -w0 "$tmp/srgb.icc")',"
  echo "  };"
  echo "})(globalThis.RA = globalThis.RA || {});"
} > js/assets.js
rm -rf "$tmp"
echo "js/assets.js: $(wc -c < js/assets.js) Bytes"
