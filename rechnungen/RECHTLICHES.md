# Rechtliche Grundlagen und Umsetzung

**Stand: Dezember 2026.** Diese Übersicht beschreibt die Rechtslage in Deutschland für Rechnungen und wie die App
die Anforderungen umsetzt. Sie ersetzt keine Steuer- oder Rechtsberatung. Gesetze ändern sich: Prüfen Sie im
Zweifel die aktuelle Fassung oder fragen Sie Ihre Steuerberatung.

## 1. Pflichtangaben (§ 14 Abs. 4 UStG)

| Nr. | Pflichtangabe | Umsetzung in der App |
|---|---|---|
| 1 | Vollständiger Name und Anschrift von leistendem Unternehmer und Leistungsempfänger | Firmendaten (Einstellungen) und Kundendaten werden geprüft; fehlende Angaben blockieren das Festschreiben |
| 2 | Steuernummer oder USt-IdNr. | Pflichtfeld, Formatprüfung; Hinweis, nicht die persönliche Steuer-ID zu verwenden |
| 3 | Ausstellungsdatum | Rechnungsdatum (Pflicht), Warnung bei Datum in der Zukunft |
| 4 | Fortlaufende, einmalige Rechnungsnummer | Wird erst beim Festschreiben vergeben (keine Lücken durch gelöschte Entwürfe), Eindeutigkeit wird geprüft; getrennte Nummernkreise je Gerät möglich |
| 5 | Menge und Art der Lieferung / Umfang und Art der Leistung | Positionen mit Bezeichnung, Menge, Einheit (Pflicht) |
| 6 | Zeitpunkt der Lieferung oder Leistung | Leistungsdatum oder Leistungszeitraum (Pflicht) |
| 7 | Entgelt nach Steuersätzen aufgeschlüsselt, vereinbarte Minderungen | Summen je Steuersatz; Skonto wird mit Datum und Zahlbetrag ausgewiesen |
| 8 | Steuersatz und Steuerbetrag bzw. Hinweis auf Steuerbefreiung | Automatisch je Steuerfall (siehe Abschnitt 4) |
| 9 | Hinweis auf die Aufbewahrungspflicht des Leistungsempfängers (Leistungen im Zusammenhang mit einem Grundstück an Privatkunden) | Ankreuzfeld bei Privatkunden, Hinweistext nach § 14b Abs. 1 Satz 5 UStG |
| 10 | Angabe „Gutschrift“ bei Abrechnung im Gutschriftverfahren | Nicht unterstützt (siehe Grenzen) |

Weitere Pflichten:
- **Ausstellungsfrist:** Rechnungen an Unternehmen innerhalb von sechs Monaten nach der Leistung (§ 14 Abs. 2 UStG) – die App warnt.
- **Geschäftsbriefe von Kaufleuten und Gesellschaften:** Rechtsform, Sitz, Registergericht, Registernummer, bei GmbH/UG/AG alle Geschäftsführer bzw. Vorstände (§ 37a, § 125a HGB, § 35a GmbHG, § 80 AktG) – die App druckt sie in die Fußzeile und warnt, wenn sie fehlen.

## 1a. Angebote und Auftragsbestätigungen

- Angebote und Auftragsbestätigungen sind **keine Rechnungen** im Sinne des UStG, aber **Geschäftsbriefe**: Bei Kaufleuten und Gesellschaften gehören Firma, Rechtsform, Sitz, Registergericht, Registernummer und ggf. alle Geschäftsführer darauf (§ 37a, § 125a HGB, § 35a GmbHG, § 80 AktG) – die App druckt diese Angaben in die Fußzeile.
- Ein Angebot ist für den Anbietenden bindend (§ 145 BGB). Die App druckt die **Bindefrist** („gültig bis“, § 148 BGB) und warnt, wenn sie fehlt.
- Gegenüber Verbrauchern ist der **Gesamtpreis inklusive Umsatzsteuer** anzugeben (Preisangabenverordnung) – die Bruttosumme steht auf jedem Beleg.
- Versendete Angebote und Auftragsbestätigungen sind Handelsbriefe: **6 Jahre** aufbewahren (§ 257 Abs. 4 HGB, § 147 Abs. 3 AO). Erstellte Belege sind in der App gesperrt (Prüfsumme) und Teil des ZIP-Archivs.
- Angebote und Auftragsbestätigungen enthalten bewusst **keine Rechnungs-XML** und keinen GiroCode, damit sie nicht als Rechnung verarbeitet werden.
- Beim Umwandeln wird die Auftragsnummer in der Rechnung angegeben und in der E-Rechnung als Auftragsreferenz (BT-14) übermittelt; Artikelnummern als Verkäufer-Artikelnummer (BT-155).

## 1b. Kleingewerbe (Einzelunternehmen ohne Handelsregister)

- Ein **Kleingewerbe** ist ein Gewerbe ohne Eintrag im Handelsregister (kein Kaufmann im Sinne des HGB). Es ist die Standard-Rechtsform der App.
- Auf Rechnungen muss der **vollständige Name** des Unternehmers stehen (§ 14 Abs. 4 Nr. 1 UStG) – bei einem Kleingewerbe also Vor- und Nachname. Eine Geschäftsbezeichnung ist zusätzlich erlaubt (Feld „Name“ = Geschäftsbezeichnung, Feld „Inhaber/in“ = Vor- und Nachname; die App druckt beides).
- Rechtsformzusätze wie „e. K.“, „GmbH“ oder „UG“ dürfen ohne Handelsregistereintrag nicht verwendet werden; umgekehrt müssen eingetragene Firmen ihren Zusatz führen (§ 19 HGB, § 4 GmbHG). Die App prüft beides und warnt.
- Ist eine Geschäftsbezeichnung als Name eingetragen, druckt die App den Inhabernamen („Inh. Vor- und Nachname“) im Briefkopf und in der Fußzeile.
- **Ohne Mehrwertsteuer** (Voreinstellung der App) bedeutet rechtlich: Kleinunternehmerregelung nach § 19 UStG. Sie setzt voraus, dass Sie sie beim Finanzamt gewählt haben und die Umsatzgrenzen einhalten (Abschnitt 2).
- **Kleingewerbe ist nicht dasselbe wie Kleinunternehmer:** Die Kleinunternehmerregelung (§ 19 UStG, Abschnitt 2) ist eine reine Umsatzsteuer-Regel und unabhängig von der Rechtsform. Ein Kleingewerbe kann sie nutzen (dann keine Umsatzsteuer auf Rechnungen) – oder regulär Umsatzsteuer ausweisen. In der App ist das ein eigenes Häkchen in den Einstellungen.

## 2. Kleinunternehmer (§ 19 UStG, § 34a UStDV)

- Seit 1.1.2025: Vorjahresumsatz höchstens **25.000 €** und im laufenden Jahr höchstens **100.000 €**. Wird die 100.000-€-Grenze im laufenden Jahr überschritten, gilt ab diesem Umsatz die Regelbesteuerung.
- Umsätze von Kleinunternehmern sind steuerfrei; auf der Rechnung muss ein **Hinweis auf die Steuerbefreiung für Kleinunternehmer** stehen. Ein bestimmter Wortlaut ist nicht vorgeschrieben. Die App verwendet: *„Umsatzsteuerfrei aufgrund der Kleinunternehmerregelung gemäß § 19 UStG.“*
- Kleinunternehmer dürfen weiterhin Papier- oder PDF-Rechnungen ausstellen (keine E-Rechnungspflicht bei der Ausstellung), müssen E-Rechnungen aber empfangen können.
- Wer als Kleinunternehmer dennoch Umsatzsteuer ausweist, schuldet sie (§ 14c UStG) – die App warnt.
- Die App zeigt einen **Kleinunternehmer-Monitor** (Richtwert aus den App-Rechnungen) mit Warnung beim Überschreiten der Grenzen.

## 3. Kleinbetragsrechnungen (§ 33 UStDV)

Bis **250 € brutto** genügen: Name und Anschrift des Leistenden, Ausstellungsdatum, Menge und Art der Leistung,
Entgelt und Steuerbetrag in einer Summe sowie Steuersatz (bzw. Hinweis auf Steuerbefreiung). Kundenanschrift und
Steuernummer sind nicht erforderlich. Gilt nicht für Fernverkäufe, innergemeinschaftliche Lieferungen und
Reverse-Charge-Fälle. Die App erkennt Kleinbetragsrechnungen und lockert die Prüfung entsprechend.

## 4. Steuerfälle

| Steuerfall | Rechtsgrundlage | Pflichthinweis auf der Rechnung | E-Rechnung (Kategorie) |
|---|---|---|---|
| Regelbesteuerung 19 % / 7 % / 0 % | § 12 UStG (0 % z. B. Photovoltaik, § 12 Abs. 3) | Steuersatz und -betrag je Satz | S / Z |
| Kleinunternehmer | § 19 UStG | Steuerbefreiung für Kleinunternehmer | E |
| Reverse Charge Inland | § 13b UStG (z. B. Bauleistungen) | „Steuerschuldnerschaft des Leistungsempfängers“ (§ 14a Abs. 5) | AE |
| Dienstleistung an EU-Unternehmen | § 3a Abs. 2, § 13b, § 14a Abs. 1 UStG | „Steuerschuldnerschaft des Leistungsempfängers“, USt-IdNr. beider Parteien | AE |
| Innergemeinschaftliche Lieferung | § 4 Nr. 1 Buchst. b, § 6a, § 14a Abs. 3 UStG | Hinweis auf Steuerfreiheit, USt-IdNr. beider Parteien | K |
| Ausfuhrlieferung | § 4 Nr. 1 Buchst. a, § 6 UStG | Hinweis auf Steuerfreiheit | G |
| Dienstleistung an Unternehmen im Drittland | § 3a Abs. 2 UStG | Hinweis „nicht im Inland steuerbar“ | O |
| Steuerfreie Leistung | § 4 UStG (z. B. Nr. 14, 21) | Angabe der Befreiungsvorschrift | E |

EU-Fälle müssen zusätzlich in der **Zusammenfassenden Meldung** an das BZSt gemeldet werden; die Rechnung ist bis
zum 15. des Folgemonats auszustellen (§ 14a Abs. 1 UStG). Die App weist darauf hin.

## 5. E-Rechnungspflicht (Wachstumschancengesetz, § 14 Abs. 1 UStG, § 27 Abs. 38 UStG)

| Zeitraum | Regel |
|---|---|
| seit 1.1.2025 | Alle inländischen Unternehmen müssen E-Rechnungen **empfangen** können |
| bis 31.12.2026 | Ausstellung von Papier- oder PDF-Rechnungen weiterhin erlaubt (PDF nur mit Zustimmung des Empfängers) |
| 2027 | **Pflicht zur Ausstellung** bei Inlandsumsätzen an Unternehmen, wenn der Gesamtumsatz des Vorjahres **über 800.000 €** lag; darunter Übergang bis 31.12.2027 |
| ab 1.1.2028 | E-Rechnungspflicht für alle inländischen B2B-Umsätze |

Ausgenommen sind Rechnungen an Privatpersonen, Kleinunternehmer (bei der Ausstellung), Kleinbetragsrechnungen bis
250 € und Fahrausweise.

Eine E-Rechnung ist eine Rechnung in einem strukturierten elektronischen Format nach der europäischen Norm
**EN 16931**. Zulässig sind insbesondere **XRechnung** und **ZUGFeRD ab Version 2.0.1** – nicht aber die
ZUGFeRD-Profile MINIMUM und BASIC WL. Ein reines PDF ist keine E-Rechnung.

Nach dem zweiten BMF-Schreiben vom **15. Oktober 2025** sind bei hybriden Formaten (ZUGFeRD) die **XML-Daten
maßgeblich**; inhaltliche Abweichungen zwischen Bild und XML sind zu vermeiden.

**Umsetzung in der App:**
- Jedes PDF ist **ZUGFeRD 2 / Factur-X, Profil EN 16931** (PDF/A-3b mit eingebetteter `factur-x.xml`, Beziehung *Alternative*). Bild und XML entstehen aus denselben Daten.
- **XRechnung 3.0** (UN/CEFACT CII) als separate XML-Datei, z. B. für Behörden mit Leitweg-ID. XRechnung 3.0 ist laut KoSIT mindestens bis 31.07.2027 gültig; eine Version 4.0 ist angekündigt.
- Die App prüft die XRechnung-spezifischen Pflichtfelder (Kontakt des Verkäufers, elektronische Adresse des Käufers, Käuferreferenz/Leitweg-ID, IBAN).
- Skonto wird maschinenlesbar nach der XRechnung-Konvention (`#SKONTO#TAGE=…#PROZENT=…#`) übergeben.
- Ohne USt-IdNr. (z. B. Kleinunternehmer) wird die Steuernummer zusätzlich als Verkäuferkennung (BT-29) übermittelt, damit die Regel BR-CO-26 erfüllt ist.
- **Validierung:** Alle Steuerfälle wurden mit dem Mustang-Validator 2.27.0 (veraPDF 1.30, Schematron EN 16931, Factur-X und XRechnung 3.0) geprüft und sind gültig.
- **Empfang:** „E-Rechnung prüfen“ zeigt XRechnungen (CII/UBL) und ZUGFeRD-PDFs lesbar an und prüft die Rechenwerte.

## 6. Unveränderbarkeit, Aufbewahrung und GoBD

- **Unveränderbarkeit:** Beim Festschreiben werden Inhalt, Firmen- und Kundendaten als Schnappschuss gespeichert, mit Zeitstempel und **SHA-256-Prüfsumme** versehen und protokolliert. Festgeschriebene Rechnungen lassen sich weder ändern noch löschen; Korrekturen erfolgen über eine **Stornorechnung** (Typ 381 mit Bezug auf die Originalrechnung) und eine neue Rechnung.
- **Protokoll:** Festschreiben, Export, Zahlungseingang, Storno, Sicherung und Änderungen am Nummernkreis werden mit Zeitstempel protokolliert.
- **Aufbewahrungsfrist:** **8 Jahre** für Rechnungen und Buchungsbelege (seit 1.1.2025 durch das Bürokratieentlastungsgesetz IV, § 14b Abs. 1 UStG, § 147 Abs. 3 AO), beginnend mit dem Ende des Kalenderjahres der Ausstellung. Für Unternehmen des Finanzsektors gelten abweichende Regeln.
- **Originalformat:** E-Rechnungen sind im Originalformat (XML bzw. PDF mit XML) aufzubewahren. Das **ZIP-Archiv** der App enthält beides.
- **Aufbewahrungsort:** im Inland bzw. elektronisch im übrigen Gemeinschaftsgebiet (§ 14b Abs. 2 UStG). Prüfen Sie, wo Ihr Cloud-Speicher die Daten ablegt.
- **Gestaltung:** Das Corporate Design (Farbe, Schrift, Logo) ist jederzeit änderbar. Beim Festschreiben wird das Design mit dem Beleg gespeichert, damit ein späterer Ausdruck exakt dem versendeten Beleg entspricht.
- **Verfahrensdokumentation:** Die GoBD verlangen eine Beschreibung Ihres Ablaufs (wer erstellt Rechnungen, wie wird gesichert und archiviert). Diese Datei und das Protokoll der App können dafür als Grundlage dienen.

## 7. Datenschutz (DSGVO)

- Verarbeitung ausschließlich lokal auf dem Gerät; keine Übermittlung an Dritte, keine externen Ressourcen (keine Google Fonts, keine CDNs, keine Analyse-Dienste).
- Kundendaten in Rechnungen unterliegen der gesetzlichen Aufbewahrungspflicht; ein Löschanspruch besteht insoweit nicht (Art. 17 Abs. 3 Buchst. b DSGVO). Kundendatensätze können gelöscht werden – festgeschriebene Rechnungen behalten ihren Schnappschuss.
- Für Sicherungen in Cloud-Diensten sind Sie selbst verantwortlich (ggf. Auftragsverarbeitung prüfen).

## 8. E-Mail-Versand, Produktion und Etiketten

- E-Rechnungen dürfen per E-Mail übermittelt werden. Das PDF (bzw. die XML) ist unverändert zu senden. Die App nutzt Ihr Mail-Programm; sie selbst überträgt nichts an Server.
- Produktionsstatus, Liefer-/Abholdatum und interne Notizen sind betriebsinterne Angaben. Sie sind veränderbar, gehören nicht zum festgeschriebenen Belegeinhalt und erscheinen nicht auf Belegen. Das Lieferdatum wird beim Umwandeln als Leistungsdatum der Rechnung vorgeschlagen (§ 14 Abs. 4 Nr. 6 UStG).
- Etiketten sind interne Hilfsmittel ohne rechtliche Vorgaben.

## 9. Verzug

Bei Verbrauchern tritt Verzug 30 Tage nach Fälligkeit und Zugang der Rechnung nur ein, wenn darauf in der Rechnung
besonders hingewiesen wurde (§ 286 Abs. 3 BGB). Wer das nutzen möchte, kann einen entsprechenden Satz in den
Schlusstext aufnehmen.

## Quellen

- [BMF: Fragen und Antworten zur E-Rechnung](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html)
- [IHK Köln: BMF-Schreiben zur E-Rechnung vom 15.10.2025](https://www.ihk.de/koeln/hauptnavigation/recht-steuern/steuern/bmf-schreiben-zur-e-rechnung-vom-15-10-2025-6774012)
- [KPMG: Neues BMF-Schreiben zur E-Rechnung](https://kpmg.com/de/de/home/themen/2025/10/bmf-ust-e-rechnung-neu.html)
- [ETL: E-Rechnung 2027 und 2028, 800.000-Euro-Grenze](https://www.etl.de/e-rechnung/zeitplan/)
- [§ 34a UStDV – Rechnungen von Kleinunternehmern (dejure.org)](https://dejure.org/gesetze/UStDV/34a.html)
- [§ 33 UStDV – Rechnungen über Kleinbeträge](https://www.gesetze-im-internet.de/ustdv_1980/__33.html)
- [§ 14b UStG – Aufbewahrung von Rechnungen](https://www.gesetze-im-internet.de/ustg_1980/__14b.html)
- [IHK Freiburg: Aufbewahrung von Geschäftsunterlagen](https://www.ihk.de/freiburg/unternehmen-beraten/recht-steuern/steuerrecht/aufbewahrung-von-geschaeftsunterlagen-6784604)
- [IHK Rheinhessen: Pflichtangaben für Rechnungen](https://www.ihk.de/rheinhessen/recht-steuern/steuern-finanzen/steuern/umsatzsteuer/pflichtangaben-fuer-rechnungen-1453032)
- [e-rechnung-bund.de: Fehlercodes BR-CO-9 / BR-CO-26](https://e-rechnung-bund.de/faq/bei-der-erstellung-einer-erechnung-erhalte-ich-den-fehlercode-br-co-9-oder-br-co-26-was-kann-ich-tun/)
- [XRechnung 4.0 Vorabversion (cosinex)](https://blog.cosinex.de/2026/09/16/xrechnung-4-0-vorabversion-en-16931/)
