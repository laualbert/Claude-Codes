#!/usr/bin/env python3
"""Baut die fertige App zum Weitergeben.

  dist/Rechnungen.html                 eine einzige Datei: Doppelklick genügt, läuft offline
  dist/Rechnungen-App-<Version>.zip    Einzeldatei + Ordner „web“ fürs Webhosting (iPhone) + Doku

Aufruf (im Ordner rechnungen):  python3 tools/build_release.py [Zielordner]

Die Einzeldatei bettet alle Skripte, das Stylesheet und die Icons ein. Die Sicherheitsrichtlinie (CSP)
erlaubt genau diese eingebetteten Skripte und Styles über ihre SHA-256-Prüfsummen; Nachladen von außen
bleibt verboten.
"""
import base64
import hashlib
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Werden in der Web-Version erst bei Bedarf geladen (siehe RA.ui.loadPdfLibs)
LAZY = ['vendor/pdf-lib.min.js', 'vendor/fontkit.umd.min.js', 'js/assets.js', 'js/pdf.js', 'js/labels.js']
WEB = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'vendor', 'icons']
DOCS = ['README.md', 'RECHTLICHES.md', 'LICENSE']

LIESMICH = """Rechnungen – Angebote, Aufträge und Rechnungen (Version {version})
======================================================================

SOFORT LOSLEGEN (Mac oder PC)
  „Rechnungen.html“ doppelklicken. Die App öffnet sich im Browser und
  funktioniert ohne Internet. Die Daten bleiben in diesem Browser auf
  diesem Gerät. Unter „Daten“ sehen Sie, wo und wie viel gespeichert ist.
  Tipp: immer denselben Browser verwenden und regelmäßig unter „Daten“
  eine Datensicherung erstellen.

AUF DEM IPHONE (UND MAC) ALS APP INSTALLIEREN
  Dafür muss die App unter einer Web-Adresse (https) liegen: den Inhalt
  des Ordners „web“ auf einen Webspace laden, z. B. kostenlos mit
  GitHub Pages. Dann die Adresse öffnen:
    iPhone: Safari → Teilen → „Zum Home-Bildschirm“
    Mac:    Safari → Ablage → „Zum Dock hinzufügen“
  Danach startet die App wie eine normale App und läuft auch offline.

WICHTIG
  – Jedes Gerät speichert für sich. Zum Übertragen unter „Daten“ eine
    Datensicherung erstellen und auf dem anderen Gerät einspielen.
  – Festgeschriebene Rechnungen sind unveränderbar (GoBD). Korrekturen
    nur per Stornorechnung.
  – Rechnungen 8 Jahre aufbewahren. Details und Rechtsgrundlagen in
    RECHTLICHES.md – die App ersetzt keine Steuerberatung.

Open Source (MIT-Lizenz), siehe LICENSE.
"""


def read(rel, embed=True):
    with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        s = f.read().replace('\r\n', '\n')
    if not embed:
        return s
    low = s.lower()
    for bad in ('</script', '<!--', '<script', '</style', '\x00'):
        if bad in low:
            raise SystemExit(f'{rel}: enthält {bad!r} und kann nicht sicher eingebettet werden')
    return s


def b64file(rel):
    with open(os.path.join(ROOT, rel), 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')


def csp_hash(code):
    return "'sha256-" + base64.b64encode(hashlib.sha256(code.encode('utf-8')).digest()).decode('ascii') + "'"


def build_single():
    page = read('index.html', embed=False)
    scripts, styles = [], []

    css = read('css/app.css')
    styles.append(csp_hash(css))
    page = page.replace('<link rel="stylesheet" href="css/app.css">', '<style>' + css + '</style>')

    page = page.replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
    page = page.replace('icons/icon.svg', 'data:image/svg+xml;base64,' + b64file('icons/icon.svg'))
    page = page.replace('icons/apple-touch-icon.png', 'data:image/png;base64,' + b64file('icons/apple-touch-icon.png'))

    def inline(m):
        code = read(m.group(1))
        scripts.append(csp_hash(code))
        return '<script>' + code + '</script>'

    page = re.sub(r'<script src="([^"]+)"></script>', inline, page)
    extra = ''
    for rel in LAZY:
        code = read(rel)
        scripts.append(csp_hash(code))
        extra += '<script>' + code + '</script>\n'
    page = page.replace('</body>', extra + '</body>')

    csp = ("default-src 'none'; script-src " + ' '.join(scripts) + '; style-src ' + ' '.join(styles)
           + "; img-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
    page, n = re.subn(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
                      lambda m: f'<meta http-equiv="Content-Security-Policy" content="{csp}">', page)
    if n != 1:
        raise SystemExit('CSP-Meta-Tag nicht gefunden')
    for leftover in ('src="js/', 'src="vendor/', 'href="css/', 'icons/'):
        if leftover in page:
            raise SystemExit(f'Nicht eingebettet: {leftover}')
    return page


def main():
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist'))
    os.makedirs(out, exist_ok=True)
    version = re.search(r"APP_VERSION = '([^']+)'", read('js/core.js')).group(1)

    page = build_single()
    single = os.path.join(out, 'Rechnungen.html')
    with open(single, 'w', encoding='utf-8') as f:
        f.write(page)

    zpath = os.path.join(out, f'Rechnungen-App-{version}.zip')
    base = 'Rechnungen-App'
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(single, f'{base}/Rechnungen.html')
        z.writestr(f'{base}/LIESMICH.txt', LIESMICH.format(version=version))
        for rel in DOCS:
            z.write(os.path.join(ROOT, rel), f'{base}/{rel}')
        for rel in WEB:
            p = os.path.join(ROOT, rel)
            if os.path.isfile(p):
                z.write(p, f'{base}/web/{rel}')
                continue
            for dirpath, dirnames, files in os.walk(p):
                dirnames.sort()
                for name in sorted(files):
                    if name.startswith('.'):
                        continue
                    full = os.path.join(dirpath, name)
                    z.write(full, f'{base}/web/' + os.path.relpath(full, ROOT).replace(os.sep, '/'))
    print(f'{single}  ({os.path.getsize(single) // 1024} KB)')
    print(f'{zpath}  ({os.path.getsize(zpath) // 1024} KB)')


if __name__ == '__main__':
    main()
