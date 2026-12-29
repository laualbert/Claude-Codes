# Rechnungen – Angebote, Aufträge und Rechnungen mit E-Rechnung

Eine kostenlose, quelloffene Web-App (PWA) für Angebote, Auftragsbestätigungen und Rechnungen nach deutschem Recht –
mit Kunden- und Artikelstamm, Produktionsübersicht und Etikettendruck.
Läuft auf **iPhone, iPad und Mac** im Browser bzw. als installierte App, auch **offline**.
Alle Daten bleiben auf dem Gerät – kein Server, kein Konto, keine Tracker.

## Was die App kann

- **Angebote → Auftragsbestätigungen → Rechnungen:** Ein Angebot wird mit einem Tipp zum Auftrag oder direkt zur Rechnung; Positionen, Kunde und Steuerfall werden übernommen, die Belege sind miteinander verknüpft (das Angebot wird automatisch „angenommen“, der Auftrag „abgerechnet“). Eigene Nummernkreise: `AN-…`, `AB-…`, `RE-…`.
- **Per E-Mail senden:** Öffnet die Mail-App (iPhone/Mac) mit vorbereitetem Text und angehängtem PDF bzw. eine fertige E-Mail an den Kunden. Vorlagen für Betreff und Text sind einstellbar.
- **Kundenstamm** mit automatischen, eindeutigen Kundennummern (`K-0001`) und allen Belegen je Kunde.
- **Artikel- und Leistungsstamm** (Material, Dienstleistung, Ware) mit Artikelnummer (`A-0001`), Preis, Einheit und Steuersatz – z. B. „Gravur auf bereitgestelltem Material“. Einfügen per „Aus Artikelstamm“, Positionen lassen sich mit ☆ in den Stamm übernehmen. Die Artikelnummer landet auch in der E-Rechnung.
- **Produktion:** Übersicht aller offenen Aufträge nach Fertigstellungstermin (überfällig, heute, nächste 7 Tage, später) mit Kunde, Positionen, interner Notiz und Status je Position (offen → in Arbeit → fertig), „Geliefert/abgeholt“ und direktem Weg zur Rechnung.
- **Etiketten** für die Fertigung je Position oder je Stück: A4-Bögen (70 × 37 mm, 105 × 42,3 mm, 63,5 × 38,1 mm, mit Startposition für angebrochene Bögen) oder Etikettendrucker (62 × 29 mm, 102 × 51 mm), optional mit QR-Code.
- **Kleingewerbe ohne Mehrwertsteuer** ist voreingestellt (Kleinunternehmerregelung § 19 UStG, mit Pflichthinweis auf jeder Rechnung und Überwachung der Umsatzgrenzen). Umschalten auf „mit Mehrwertsteuer“ jederzeit in den Einstellungen.
- **Corporate Design:** Hauptfarbe (mit Farbvorschlägen), Schrift (Modern/Klassisch), Logo mit Position (links, rechts, mittig) und Größe, Firmenname ein/aus, Farbe auch für die App-Oberfläche – mit Live-Vorschau und Muster-PDF. Änderungen gelten für alle neuen Belege; bereits erstellte bleiben unverändert.
- **Rechnungen mit allen Pflichtangaben** nach § 14 Abs. 4 UStG – die App prüft vor dem Festschreiben jede Angabe und erklärt, was fehlt.
- **E-Rechnung inklusive:** Jedes PDF ist eine hybride E-Rechnung **ZUGFeRD / Factur-X (Profil EN 16931)** im Format **PDF/A-3b** mit eingebetteter XML. Zusätzlich gibt es **XRechnung 3.0** (für Behörden mit Leitweg-ID).
- **Steuerfälle:** Regelbesteuerung (19 %, 7 %, 0 %), **Kleinunternehmer (§ 19 UStG)**, Reverse Charge (§ 13b UStG, EU-Dienstleistungen), innergemeinschaftliche Lieferung, Ausfuhr, nicht steuerbare Drittlandsleistungen, steuerfreie Leistungen nach § 4 UStG – jeweils mit dem gesetzlich vorgeschriebenen Hinweistext.
- **GoBD-konform:** Fortlaufende, eindeutige Rechnungsnummern; festgeschriebene Rechnungen sind unveränderbar (SHA-256-Prüfsumme, Protokoll). Korrekturen nur per **Stornorechnung**.
- **Kunden**, Zahlungsstatus (offen/überfällig/bezahlt), Skonto, **GiroCode** (QR-Code für Banking-Apps), Logo, Leistungszeitraum, Bestellnummer.
- **Kleinunternehmer-Monitor** für die Grenzen 25.000 € / 100.000 €.
- **E-Rechnung prüfen:** Empfangene XRechnungen und ZUGFeRD-PDFs lesbar anzeigen (Empfangspflicht seit 1.1.2025).
- **Datensicherung & Geräteabgleich** (JSON), **ZIP-Archiv** (PDF + XML) für die 8-jährige Aufbewahrung, **CSV-Rechnungsausgangsbuch** für Buchhaltung/Steuerberatung.

Die rechtlichen Grundlagen und wie die App sie umsetzt, stehen in [RECHTLICHES.md](RECHTLICHES.md).

## Installation

Die App ist eine einzige Webseite ohne Build-Schritt. Für das iPhone muss sie über **https** erreichbar sein,
z. B. über GitHub Pages dieses Repositorys (nach dem Zusammenführen in `main`, voraussichtlich
`https://laualbert.github.io/Claude-Codes/rechnungen/`) oder jeden anderen statischen Webspace.

**iPhone / iPad**
1. Adresse in **Safari** öffnen.
2. **Teilen** → **„Zum Home-Bildschirm“**.
3. Ab jetzt nur noch über das neue Symbol starten. Die installierte App hat einen eigenen, dauerhaften Speicher und läuft offline.

**Mac**
- Safari (ab macOS 14): Adresse öffnen → **Ablage → „Zum Dock hinzufügen“** – die App erscheint wie ein normales Programm im Dock.
- Chrome/Edge: Symbol „App installieren“ in der Adressleiste.
- Ohne Internet/Server: die Einzeldatei **`Rechnungen.html`** doppelklicken (siehe unten).

> **Wichtig:** Jedes Gerät (und jede installierte App) hat einen eigenen Datenbestand. Zum Abgleich zwischen
> iPhone und Mac: **Datensicherung → Sicherung erstellen** (z. B. in iCloud Drive speichern) und auf dem anderen Gerät
> **Sicherung einspielen → Zusammenführen**. Vergeben Sie unter *Einstellungen → Rechnungsnummern* je Gerät ein
> eigenes Kürzel (z. B. `M` und `I`), dann können nie doppelte Rechnungsnummern entstehen.

**Einzeldatei und Download-Paket**

`python3 tools/build_release.py` erzeugt in `dist/`:

- `Rechnungen.html` – die komplette App in **einer** Datei (alle Skripte, Schriften und Icons eingebettet,
  Sicherheitsrichtlinie über Prüfsummen). Doppelklick genügt, läuft offline in Safari, Chrome, Edge und Firefox.
- `Rechnungen-App-<Version>.zip` – Einzeldatei, Ordner `web/` zum Hochladen auf einen Webspace (für die
  Installation auf dem iPhone) und eine Kurzanleitung `LIESMICH.txt`.

Wird die Einzeldatei lokal geöffnet, nutzen manche Browser (z. B. Safari) nur den kleinen „localStorage“
(ca. 5 MB). Die App zeigt unter *Daten* den Füllstand und warnt rechtzeitig; für den Dauerbetrieb ist die
installierte Web-App (viel mehr Speicher) die bessere Wahl. Logos werden nur einmal gespeichert – Belege
verweisen über die SHA-256-Prüfsumme darauf.

Ein DMG ist nicht nötig: Die über „Zum Dock hinzufügen“ installierte Web-App verhält sich wie eine Mac-App,
braucht keine Freigabe durch Gatekeeper und aktualisiert sich selbst.

## Erste Schritte

1. **Einstellungen:** Name bzw. Geschäftsbezeichnung und Inhaber/in, Anschrift, Steuernummer, Bankverbindung eintragen; „Ohne Mehrwertsteuer“ oder „Mit Mehrwertsteuer“ wählen; unter **Corporate Design** Logo, Farbe und Schrift festlegen.
2. **Stammdaten:** Kunden (bei EU-Unternehmen mit USt-IdNr., bei Behörden mit Leitweg-ID) sowie Artikel & Leistungen anlegen.
3. **Angebot** erstellen → **Per E-Mail senden**.
4. Angenommen? **In Auftrag umwandeln** und den Fertigstellungstermin setzen. Der Auftrag erscheint unter **Produktion** – Positionen abhaken, **Etiketten** drucken.
5. **Geliefert/abgeholt** → **Rechnung erstellen** → festschreiben → **PDF mit E-Rechnung** unverändert an den Kunden senden.
6. Regelmäßig **Datensicherung** und am Jahresende das **ZIP-Archiv** erstellen.

### E-Mail-Versand

Ohne eigenen Server kann eine Web-App keine E-Mails selbst verschicken (dafür bräuchte sie Zugangsdaten zu Ihrem
Postfach). Die App öffnet deshalb Ihr Mail-Programm: Auf iPhone und Mac über **„Mail-App mit PDF öffnen“**
(Teilen-Menü → Mail; PDF und Text sind eingefügt, die Empfängeradresse liegt in der Zwischenablage) oder über
**„E-Mail-Programm + PDF speichern“** (fertige E-Mail an den Kunden, das PDF hängen Sie an).

## Datenschutz

Die App verarbeitet alle Daten ausschließlich lokal im Browser-Speicher (IndexedDB). Es werden keine Daten an
Server übertragen, keine Schriften oder Skripte von Drittanbietern geladen und keine Cookies gesetzt
(Content-Security-Policy `default-src 'self'`). Sie entscheiden selbst, wohin PDFs und Sicherungen gehen.

## Grenzen (bewusst nicht enthalten)

- Anzahlungs-, Abschlags- und Schlussrechnungen, Teilzahlungen, Teillieferungen eines Auftrags
- Fremdwährungen (nur Euro), Gutschriften im Gutschriftverfahren (§ 14 Abs. 2 Satz 2 UStG)
- Mahnwesen, Lagerbestand, automatische Synchronisation zwischen Geräten, DATEV-Schnittstelle, direkter E-Mail-Versand ohne Mail-Programm
- Differenzbesteuerung, Durchschnittssätze (§ 24 UStG)

Für solche Fälle bitte eine spezialisierte Software oder die Steuerberatung nutzen.

## Technik

Reines HTML/CSS/JavaScript ohne Framework und ohne Build-Schritt.

| Datei | Aufgabe |
|---|---|
| `js/money.js` | Exakte Dezimalrechnung mit BigInt (kaufmännisches Runden) |
| `js/legal.js` | Steuerfälle, Pflichtangaben-Prüfung, Formatprüfungen (IBAN, USt-IdNr. …) |
| `js/calc.js` | Summen nach EN 16931 (Steuer je Steuersatz) |
| `js/xml.js` | E-Rechnung im CII-Format (ZUGFeRD EN 16931 und XRechnung 3.0) |
| `js/pdf.js` | PDF nach DIN 5008, PDF/A-3b, eingebettete Factur-X-XML |
| `js/viewer.js` | Lesen empfangener E-Rechnungen (CII, UBL, ZUGFeRD-PDF) |
| `js/core.js` | Belegarten, Nummernkreise, Festschreiben (GoBD), Umwandeln, E-Mail-Texte, Sicherung |
| `js/views.js` | Oberfläche: Belege, Produktion, Kunden, Artikel, Einstellungen, Archiv |
| `js/labels.js` | Etiketten-PDF für die Fertigung |
| `js/app.js` | Navigation, Ereignisse, Start |
| `js/assets.js` | Eingebettete Schrift (Inter, Teilmenge) und sRGB-Farbprofil – erzeugt mit `tools/build_assets.sh` |
| `vendor/` | pdf-lib, fontkit, qrcode-generator (MIT) – siehe `vendor/LICENSES.md` |
| `sw.js` | Offline-Cache (bei Änderungen `CACHE`-Version erhöhen) |

### Tests

```bash
node --test tests/unit.test.js                     # Rechenlogik, Prüfregeln, XML
python3 -m http.server 8765 &                      # App lokal bereitstellen
npm i -D playwright && node tests/e2e.js http://127.0.0.1:8765/ tests/out   # Browser-Test (Desktop + iPhone)
tools/validate.sh tests/out                        # E-Rechnungen offiziell prüfen (Java + Mustang-CLI)
python3 tools/build_release.py /tmp/rel && node tests/e2e.js file:///tmp/rel/Rechnungen.html tests/out-single   # Einzeldatei testen
```

Die erzeugten Dateien wurden mit dem **Mustang-Validator 2.27.0** geprüft (veraPDF 1.30 für PDF/A-3b sowie
die Schematron-Regeln EN 16931, Factur-X/ZUGFeRD und XRechnung 3.0) – alle Testfälle sind gültig.

## Lizenz

MIT – siehe [LICENSE](LICENSE). Keine Steuer- oder Rechtsberatung; Nutzung auf eigene Verantwortung.
