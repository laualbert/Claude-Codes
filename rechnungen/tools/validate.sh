#!/bin/bash
# Prüft alle PDF- und XML-Dateien eines Ordners mit dem Mustang-Validator
# (veraPDF für PDF/A-3, Schematron für EN 16931, ZUGFeRD/Factur-X und XRechnung).
# Voraussetzung: Java 11+ und Mustang-CLI, z. B. von Maven Central:
#   https://repo1.maven.org/maven2/org/mustangproject/Mustang-CLI/
# Aufruf: MUSTANG=/pfad/Mustang-CLI.jar tools/validate.sh <ordner>
set -u
dir="${1:?Ordner angeben}"
jar="${MUSTANG:-Mustang-CLI.jar}"
fail=0
for f in "$dir"/*.pdf "$dir"/*.xml; do
  [ -e "$f" ] || continue
  out=$(java -jar "$jar" --action validate --source "$f" --disable-file-logging 2>/dev/null)
  status=$(echo "$out" | grep -o '<summary status="[a-z]*"/>' | tail -1 | sed 's/.*status="\([a-z]*\)".*/\1/')
  echo "$(basename "$f"): ${status:-unbekannt}"
  if [ "$status" != "valid" ]; then fail=1; echo "$out" | grep -E '<error' | head -10; fi
done
exit $fail
