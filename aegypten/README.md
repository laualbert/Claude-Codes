# Englisch & Ägyptisch 🇬🇧🇪🇬

Kleine Offline-Lern-App (PWA) fürs Handy, aufgebaut wie die Litauen-App:
geschmeidiges Reise-Englisch für Ägypten plus die ägyptischen Höflichkeits-Basics.

- **Englisch (5 Lektionen):** Höflich starten · Im Hotel · Geld wechseln · Restaurant · Basar & Taxi
- **Ägyptisch (2 kurze Lektionen):** Hallo & Tschüss · Danke & höflich
- Jede Lektion: **Lernen → Üben → Mini-Dialog**, alle Lektionen sind sofort offen
- **Vorlesen 🔊 / 🐢 langsam** mit der Stimme des Handys (geht auch offline)
- **„❌ Nicht: …“** zeigt typische deutsche Fehler, z. B. „Can I change here my money?“
- **Spickzettel:** alle Sätze, antippen = groß anzeigen (für Rezeption oder Taxifahrer)
- **Abschluss-Check:** 20 gemischte Fragen

## Vor dem Flug (wichtig!)

1. Die Seite **einmal mit Internet** öffnen.
2. Unten warten, bis **„✓ Offline verfügbar“** steht.
3. Zum Home-Bildschirm hinzufügen:
   - **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“
   - **Android (Chrome):** Menü ⋮ → „App installieren“
4. Flugmodus an, App vom Home-Bildschirm starten. Fertig.

Der Fortschritt wird lokal im Browser gespeichert. Unten in der App kannst du ihn zurücksetzen
(zweimal tippen) und das automatische Vorlesen an- oder ausschalten.

## Technik

Reines HTML/CSS/JS ohne Build-Schritt. Die Inhalte stehen oben im Script unter `LESSONS`.
`sw.js` cacht alle Dateien. Nach Änderungen die `CACHE`-Version in `sw.js` erhöhen, damit das
Update auch auf installierten Geräten ankommt.
