'use strict';
/*
 * End-to-End-Test im echten Browser (Playwright/Chromium), Desktop und iPhone-Ansicht.
 * Ablauf: Einstellungen → Kunde → Artikel → Angebot → Auftrag → Produktion/Etiketten → Rechnung
 *         → weitere Rechnung, Zahlung, Storno, Kleinunternehmer → Sicherung, Archiv, CSV → E-Rechnung prüfen → Import.
 * Aufruf: Webserver im App-Ordner starten (z. B. `python3 -m http.server 8765`), dann
 *   node tests/e2e.js http://127.0.0.1:8765/ <Ausgabeordner>
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:8765/';
const OUT = process.argv[3] || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const YEAR = new Date().getFullYear();

function assert(cond, msg) { if (!cond) throw new Error('FEHLER: ' + msg); console.log('  ✓ ' + msg); }

async function fill(page, selector, value) {
  const el = page.locator(selector);
  await el.fill('');
  await el.fill(value);
}

const isoIn = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };

async function run(deviceName) {
  const browser = await chromium.launch();
  const ctxOpts = deviceName ? { ...devices[deviceName] } : { viewport: { width: 1280, height: 900 } };
  delete ctxOpts.defaultBrowserType;
  const context = await browser.newContext({ ...ctxOpts, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const tag = deviceName ? 'mobile' : 'desktop';
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${tag}-${name}.png`) });
  const download = async (clickSelector) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(clickSelector)]);
    const file = path.join(OUT, `${tag}-${dl.suggestedFilename()}`);
    await dl.saveAs(file);
    return file;
  };
  const sheetDownload = async () => download('.modal-actions button:has-text("Herunterladen")');
  const confirmModal = (label) => page.click(`.modal-actions button:has-text("${label}")`);
  const pickArticle = async (name) => {
    await page.click('[data-action="item-from-article"]');
    await page.waitForSelector('.art-row');
    await page.click(`.art-row:has-text("${name}")`);
    await page.waitForTimeout(150);
  };

  console.log(`\n=== ${deviceName || 'Desktop'} ===`);
  await page.goto(BASE);
  await page.waitForSelector('.notice.warn');
  assert(await page.locator('text=Willkommen').count() === 1, 'Willkommenshinweis bei leeren Firmendaten');

  /* ---------- Einstellungen ---------- */
  await page.goto(BASE + '#/einstellungen');
  const company = {
    'company.name': 'Muster Gravur GmbH', 'company.street': 'Musterstraße 12', 'company.zip': '10115', 'company.city': 'Berlin',
    'company.phone': '+49 30 1234567', 'company.email': 'info@muster-gravur.example', 'company.contactName': 'Erika Muster',
    'company.taxNumber': '27/123/45678', 'company.vatId': 'DE123456789', 'company.accountHolder': 'Muster Gravur GmbH',
    'company.bankName': 'Musterbank', 'company.iban': 'DE02 1203 0000 0000 2020 51', 'company.bic': 'BYLADEM1001',
  };
  await page.selectOption('[name="company.legalForm"]', 'gmbh');
  for (const [k, v] of Object.entries(company)) await fill(page, `[name="${k}"]`, v);
  await fill(page, '[name="company.registerCourt"]', 'Amtsgericht Charlottenburg');
  await fill(page, '[name="company.registerNumber"]', 'HRB 123456 B');
  await fill(page, '[name="company.managingDirectors"]', 'Erika Muster');
  assert(await page.locator('input[name="tax.vatMode"][value="none"]').isChecked(), 'Voreinstellung: ohne Mehrwertsteuer (Kleingewerbe/§ 19 UStG)');
  await page.check('input[name="tax.vatMode"][value="standard"]');
  // Logo (festgeschriebene Belege verweisen per Prüfsumme darauf, gespeichert wird es nur einmal)
  const [logoChooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-action="logo-pick"]')]);
  await logoChooser.setFiles(path.join(__dirname, '..', 'icons', 'apple-touch-icon.png'));
  await page.waitForSelector('img.logo-preview');
  assert(await page.locator('input[name="tax.vatMode"][value="standard"]').isChecked(), 'Logo übernommen, Eingaben bleiben erhalten');
  // Corporate Design: Farbe, Schrift, Logo-Position
  await page.click('[data-action="design-swatch"][data-swatch="#0f766e"]');
  await page.selectOption('[name="design.font"]', 'serif');
  await page.selectOption('[name="design.logoPos"]', 'left');
  await page.waitForSelector('#design-preview .paper.font-serif.logo-left[data-accent="#0f766e"]');
  assert(true, 'Corporate Design: Vorschau zeigt Farbe, Schrift und Logo-Position live');
  await page.click('[data-action="design-pdf"]');
  await page.waitForSelector('.modal:has-text("Muster-PDF")', { timeout: 30000 });
  const designPdf = await sheetDownload();
  assert(fs.readFileSync(designPdf).slice(0, 5).toString() === '%PDF-', 'Muster-PDF mit eigenem Design');
  await page.click('[data-action="settings-save"]');
  await page.waitForSelector('.toast.success');
  assert(await page.locator('#number-preview').textContent() === `RE-${YEAR}-0001`, 'Nummernkreis Rechnung RE-JJJJ-0001');
  assert(await page.locator('#number-preview-offer').textContent() === `AN-${YEAR}-0001`, 'Nummernkreis Angebot AN-JJJJ-0001');
  assert(await page.locator('#number-preview-order').textContent() === `AB-${YEAR}-0001`, 'Nummernkreis Auftrag AB-JJJJ-0001');

  /* ---------- Kunde ---------- */
  await page.goto(BASE + '#/kunde/neu');
  for (const [k, v] of Object.entries({ name: 'Beispiel AG', contact: 'Einkauf', street: 'Hauptstraße 5', zip: '20095', city: 'Hamburg', email: 'einkauf@beispiel.example' })) {
    await fill(page, `#customer-form [name="${k}"]`, v);
  }
  await page.click('[data-action="customer-save"]');
  await page.waitForURL(/#\/kunden/);
  assert(await page.locator('.list-row:has-text("Beispiel AG"):has-text("K-0001")').count() === 1, 'Kunde mit Kundennummer K-0001 im Kundenstamm');

  /* ---------- Artikel & Leistungen ---------- */
  for (const a of [
    { type: 'service', name: 'Gravur auf bereitgestelltem Material', unit: 'H87', price: '12,50', details: 'Lasergravur nach Vorlage' },
    { type: 'material', name: 'Holzbrett Eiche', unit: 'H87', price: '24,90', details: '30 × 20 cm, geölt' },
  ]) {
    await page.goto(BASE + '#/artikel/neu');
    await page.check(`#article-form input[name="type"][value="${a.type}"]`);
    await fill(page, '#article-form [name="name"]', a.name);
    await fill(page, '#article-form [name="price"]', a.price);
    await fill(page, '#article-form [name="details"]', a.details);
    await page.selectOption('#article-form [name="unit"]', a.unit);
    await page.click('[data-action="article-save"]');
    await page.waitForURL(/#\/artikel$/);
  }
  assert(await page.locator('.list-row:has-text("A-0001")').count() === 1 && await page.locator('.list-row:has-text("A-0002")').count() === 1, 'Artikelstamm mit A-0001 und A-0002');

  /* ---------- Angebot ---------- */
  await page.goto(BASE + '#/beleg/neu?typ=angebot');
  await page.waitForSelector('#editor');
  const custId = await page.locator('[data-field="customerId"] option:has-text("Beispiel AG")').getAttribute('value');
  await page.selectOption('[data-field="customerId"]', custId);
  await page.waitForSelector('.addr');
  await pickArticle('Gravur auf bereitgestelltem Material');
  await fill(page, '[data-item="0"][data-key="quantity"]', '20');
  await pickArticle('Holzbrett Eiche');
  await fill(page, '[data-item="1"][data-key="quantity"]', '5');
  await page.waitForTimeout(700);
  const offerTotals = await page.locator('#totals').textContent();
  assert(offerTotals.includes('374,50') && offerTotals.includes('71,16') && offerTotals.includes('445,66') && offerTotals.includes('Angebotssumme'), 'Angebot: Artikel aus Stamm, Summen 374,50 + 71,16 = 445,66');
  assert(await page.locator('.art-no:has-text("A-0001")').count() === 1, 'Artikelnummer an der Position');
  await shot('01-angebot-editor');
  await page.click('[data-action="draft-finalize"]');
  await confirmModal('Angebot erstellen');
  await page.waitForSelector('.detail-head');
  assert((await page.locator('.detail-head h2').textContent()).includes(`AN-${YEAR}-0001`), `Angebot AN-${YEAR}-0001 erstellt`);
  await page.click('[data-action="doc-pdf"]');
  await page.waitForSelector('.modal:has-text("PDF bereit")', { timeout: 30000 });
  const offerPdf = await sheetDownload();
  const offerBytes = fs.readFileSync(offerPdf);
  assert(offerBytes.slice(0, 5).toString() === '%PDF-' && !offerBytes.includes('factur-x.xml'), 'Angebots-PDF ohne Rechnungs-XML');
  await page.click('[data-action="doc-mail"]');
  await page.waitForSelector('#mail-to');
  assert(await page.inputValue('#mail-to') === 'einkauf@beispiel.example' && (await page.inputValue('#mail-subject')).includes(`AN-${YEAR}-0001`), 'E-Mail-Dialog mit Empfänger und Betreff vorbefüllt');
  assert((await page.inputValue('#mail-body')).includes('445,66'), 'E-Mail-Text mit Betrag');
  await shot('02-mail');
  await confirmModal('Abbrechen');

  /* ---------- Auftrag aus Angebot ---------- */
  await page.click('[data-action="convert-order"]');
  await page.waitForSelector('#editor');
  assert(await page.locator('.notice:has-text("Erstellt aus Angebot")').count() === 1, 'Auftrag aus Angebot übernommen');
  await fill(page, '[data-field="deadline"]', isoIn(3));
  await page.click('summary');
  await fill(page, '[data-field="internalNote"]', 'Material vom Kunden: 5 Bretter, Regal 3');
  await page.waitForTimeout(700);
  await page.click('[data-action="draft-finalize"]');
  await confirmModal('Auftrag bestätigen');
  await page.waitForSelector('.detail-head');
  assert((await page.locator('.detail-head h2').textContent()).includes(`AB-${YEAR}-0001`), `Auftragsbestätigung AB-${YEAR}-0001 erstellt`);
  await page.goto(BASE + '#/belege?typ=angebot');
  assert(await page.locator('.badge.paid:has-text("Angenommen")').count() === 1, 'Angebot automatisch „Angenommen“');

  /* ---------- Produktion & Etiketten ---------- */
  await page.goto(BASE + '#/produktion');
  await page.waitForSelector('.prod-card');
  assert(await page.locator('.group-title:has-text("Nächste 7 Tage")').count() === 1, 'Auftrag in der Produktion unter „Nächste 7 Tage“');
  assert(await page.locator('.prod-note:has-text("Regal 3")').count() === 1, 'Interne Notiz sichtbar');
  await page.click('.prod-item >> nth=0 >> [data-action="prod-cycle"]');
  await page.waitForSelector('.prod-state.wip');
  await page.click('.prod-item >> nth=0 >> [data-action="prod-cycle"]');
  await page.waitForSelector('.prod-state.done');
  assert((await page.locator('.prod-card .badge').textContent()).includes('1/2'), 'Position 1 fertig (1/2)');
  await shot('03-produktion');
  await page.click('[data-action="prod-labels"]');
  await page.waitForSelector('#lab-format');
  await page.selectOption('#lab-format', 'a4_70x37');
  await confirmModal('Etiketten erstellen');
  await page.waitForSelector('.modal:has-text("Etiketten bereit")', { timeout: 30000 });
  const labelPdf = await sheetDownload();
  assert(fs.readFileSync(labelPdf).slice(0, 5).toString() === '%PDF-', 'Etiketten-PDF (A4-Bogen) erstellt');
  await page.click('.prod-item >> nth=1 >> [data-action="prod-label-item"]');
  await page.waitForSelector('#lab-format');
  await page.selectOption('#lab-format', 'roll_62x29');
  await page.check('#lab-piece');
  await confirmModal('Etiketten erstellen');
  await page.waitForSelector('.modal:has-text("5 Etiketten bereit")', { timeout: 30000 });
  const rollPdf = await sheetDownload();
  const { PDFDocument } = require('pdf-lib');
  const pages = (await PDFDocument.load(fs.readFileSync(rollPdf))).getPageCount();
  assert(pages === 5, 'Etikettendrucker: 5 Einzeletiketten (je Stück) für Position 2');
  await page.click('[data-action="prod-deliver"]');
  await confirmModal('Speichern');
  await page.waitForSelector('.modal:has-text("Rechnung erstellen?")');
  await confirmModal('Rechnung erstellen');

  /* ---------- Rechnung aus Auftrag ---------- */
  await page.waitForSelector('#editor');
  assert(await page.locator('.notice:has-text("Erstellt aus Auftragsbestätigung")').count() === 1, 'Rechnung aus Auftrag übernommen');
  assert(await page.locator('.issues.error li').count() === 0, 'Rechnung aus Auftrag erfüllt alle Pflichtangaben');
  await page.click('[data-action="draft-finalize"]');
  await confirmModal('Festschreiben');
  await page.waitForSelector('.detail-head');
  const invA = `RE-${YEAR}-0001`;
  assert((await page.locator('.detail-head h2').textContent()).includes(invA), `Rechnung ${invA} aus Auftrag festgeschrieben`);
  await page.click('[data-action="inv-xrechnung"]');
  await page.waitForSelector('.modal:has-text("XRechnung bereit")');
  const xmlA = fs.readFileSync(await sheetDownload(), 'utf8');
  assert(xmlA.includes(`<ram:SellerOrderReferencedDocument><ram:IssuerAssignedID>AB-${YEAR}-0001`) && xmlA.includes('<ram:SellerAssignedID>A-0001</ram:SellerAssignedID>'), 'E-Rechnung enthält Auftragsnummer (BT-14) und Artikelnummer (BT-155)');
  await page.click('[data-action="doc-pdf"]');
  await page.waitForSelector('.modal:has-text("PDF mit E-Rechnung bereit")', { timeout: 30000 });
  const pdfA = await sheetDownload();
  await page.click('[data-action="inv-paid"]');
  await confirmModal('Speichern');
  await page.waitForSelector('.badge.paid');
  assert(true, 'Rechnung als bezahlt markiert');
  await page.goto(BASE + '#/belege?typ=auftrag');
  assert(await page.locator('.badge:has-text("Abgerechnet")').count() === 1, 'Auftrag automatisch „Abgerechnet“');

  /* ---------- Weitere Rechnung (manuell, 19 % + 7 %, Skonto) ---------- */
  await page.goto(BASE + '#/beleg/neu?typ=rechnung');
  await page.waitForSelector('#editor');
  await page.selectOption('[data-field="customerId"]', custId);
  await page.waitForSelector('.addr');
  await fill(page, '[data-item="0"][data-key="name"]', 'Webdesign Startseite');
  await fill(page, '[data-item="0"][data-key="details"]', 'Konzept, Gestaltung & Umsetzung');
  await fill(page, '[data-item="0"][data-key="quantity"]', '12,5');
  await page.selectOption('[data-item="0"][data-key="unit"]', 'HUR');
  await fill(page, '[data-item="0"][data-key="price"]', '85');
  await page.click('[data-action="item-add"]');
  await fill(page, '[data-item="1"][data-key="name"]', 'Fachbuch „Gestaltung“');
  await fill(page, '[data-item="1"][data-key="quantity"]', '2');
  await fill(page, '[data-item="1"][data-key="price"]', '24,90');
  await page.selectOption('[data-item="1"][data-key="taxRate"]', '7');
  await page.click('summary');
  await fill(page, '[data-field="skontoPercent"]', '2');
  await fill(page, '[data-field="skontoDays"]', '10');
  await fill(page, '[data-field="orderRef"]', 'PO-4711');
  await page.waitForTimeout(700);
  const totals = await page.locator('#totals').textContent();
  assert(totals.includes('1.112,30') && totals.includes('201,88') && totals.includes('3,49') && totals.includes('1.317,67'), 'Summen korrekt (1.112,30 / 201,88 + 3,49 / 1.317,67)');
  await shot('04-rechnung-editor');
  await page.click('[data-action="draft-preview"]');
  await page.waitForSelector('.modal .paper.is-draft');
  await confirmModal('Schließen');
  await page.click('[data-action="draft-finalize"]');
  await confirmModal('Festschreiben');
  await page.waitForSelector('.detail-head');
  const invB = `RE-${YEAR}-0002`;
  assert((await page.locator('.detail-head h2').textContent()).includes(invB), `Rechnung ${invB} festgeschrieben`);
  await page.click('[data-action="doc-verify"]');
  await page.waitForSelector('.modal .ok-line');
  await page.click('.modal-actions button');
  assert(true, 'Prüfsumme bestätigt Unveränderbarkeit');
  await page.click('[data-action="doc-pdf"]');
  await page.waitForSelector('.modal:has-text("PDF mit E-Rechnung bereit")', { timeout: 30000 });
  const pdfB = await sheetDownload();
  await page.click('[data-action="inv-xrechnung"]');
  await page.waitForSelector('.modal:has-text("XRechnung bereit")');
  const xmlFileB = await sheetDownload();
  await shot('05-rechnung-detail');

  /* ---------- Storno ---------- */
  await page.click('[data-action="inv-cancel"]');
  await confirmModal('Stornorechnung erstellen');
  await page.waitForSelector('.detail-head:has-text("Stornorechnung Nr.")');
  assert((await page.locator('.detail-head h2').textContent()).includes(`RE-${YEAR}-0003`), `Stornorechnung RE-${YEAR}-0003 erstellt`);
  await page.click('[data-action="doc-pdf"]');
  await page.waitForSelector('.modal:has-text("PDF mit E-Rechnung bereit")', { timeout: 30000 });
  const stornoPdf = await sheetDownload();

  /* ---------- Kleinunternehmer + Privatkunde + Aufbewahrungshinweis ---------- */
  await page.goto(BASE + '#/einstellungen');
  await page.check('input[name="tax.vatMode"][value="none"]');
  await page.click('[data-action="settings-save"]');
  await page.waitForSelector('.toast.success');
  await page.goto(BASE + '#/beleg/neu?typ=rechnung');
  await page.waitForSelector('#editor');
  assert(await page.locator('[data-field="taxMode"]').inputValue() === 'kleinunternehmer', 'Neue Rechnung ohne Mehrwertsteuer (Kleinunternehmer)');
  await page.click('[data-action="customer-quick"]');
  await page.click('.modal input[value="b2c"]');
  await fill(page, '.modal [name="name"]', 'Anna Beispiel');
  await fill(page, '.modal [name="street"]', 'Gartenweg 7');
  await fill(page, '.modal [name="zip"]', '50667');
  await fill(page, '.modal [name="city"]', 'Köln');
  await confirmModal('Kunde speichern');
  await page.waitForTimeout(300);
  await page.check('[data-field="propertyRelated"]');
  await fill(page, '[data-item="0"][data-key="name"]', 'Montage Holzschild');
  await fill(page, '[data-item="0"][data-key="price"]', '180');
  await page.waitForTimeout(700);
  const kuTotals = await page.locator('#totals').textContent();
  assert(kuTotals.includes('180,00') && !kuTotals.includes('USt.'), 'Kleinunternehmer-Rechnung ohne USt.');
  await page.click('[data-action="draft-finalize"]');
  await confirmModal('Festschreiben');
  await page.waitForSelector('.detail-head');
  const paperText = await page.locator('.paper').textContent();
  assert(paperText.includes('§ 19 UStG') && paperText.includes('zwei Jahre lang aufzubewahren'), 'Hinweise § 19 UStG und § 14 Abs. 4 Nr. 9 UStG auf der Rechnung');
  await page.click('[data-action="doc-pdf"]');
  await page.waitForSelector('.modal:has-text("PDF mit E-Rechnung bereit")', { timeout: 30000 });
  const kuPdf = await sheetDownload();

  /* ---------- Datensicherung, Archiv, CSV ---------- */
  await page.goto(BASE + '#/daten');
  await page.click('[data-action="backup"]');
  await page.waitForSelector('.modal:has-text("Datensicherung bereit")');
  const backupFile = await sheetDownload();
  const backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  assert(backup.docs.length === 6 && backup.customers.length === 2 && backup.articles.length === 2, 'Sicherung: 6 Belege, 2 Kunden, 2 Artikel');
  const logoKeys = backup.meta.filter((m) => /^logo:[0-9a-f]{64}$/.test(m.id));
  assert(logoKeys.length === 1 && backup.docs.every((d) => d.status === 'draft' || (d.layout && d.layout.logoRef === logoKeys[0].id && !d.layout.logo)), 'Logo nur einmal gespeichert, Belege verweisen per Prüfsumme');
  await page.click('[data-action="archive"]');
  await page.waitForSelector('.modal:has-text("Archiv bereit")', { timeout: 90000 });
  const zipFile = await sheetDownload();
  const zipText = fs.readFileSync(zipFile, 'latin1');
  assert(zipText.startsWith('PK') && zipText.includes(`Angebote/${YEAR}/AN-${YEAR}-0001.pdf`) && zipText.includes(`Rechnungen/${YEAR}/RE-${YEAR}-0001_zugferd.xml`), 'ZIP-Archiv mit Angeboten, Aufträgen und Rechnungen');
  await page.click('[data-action="csv"]');
  await page.waitForSelector('.modal:has-text("Rechnungsliste bereit")');
  const csv = fs.readFileSync(await sheetDownload(), 'utf8');
  assert(csv.split('\r\n').length === 6 && csv.includes('-1112,30') && csv.includes(`AB-${YEAR}-0001`), 'CSV-Rechnungsausgangsbuch (4 Rechnungen, Storno negativ, Auftragsbezug)');
  await shot('06-daten');

  /* ---------- E-Rechnung prüfen (Empfang) ---------- */
  for (const f of [pdfB, xmlFileB]) {
    await page.goto(BASE + '#/pruefen');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-action="check-open"]')]);
    await chooser.setFiles(f);
    await page.waitForSelector('.received', { timeout: 30000 });
    const text = await page.locator('.received').textContent();
    assert(text.includes(invB) && text.includes('Beispiel AG') && text.includes('1.317,67'), 'Viewer zeigt ' + path.basename(f));
    assert(await page.locator('.checks .bad').count() === 0, 'Rechnerische Prüfung ohne Fehler');
  }

  /* ---------- Wiederherstellen in frischem Kontext (Zusammenführen) ---------- */
  const ctx2 = await browser.newContext({ ...ctxOpts, acceptDownloads: true, locale: 'de-DE' });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => problems.push('pageerror(2): ' + e.message));
  await p2.goto(BASE + '#/daten');
  await p2.waitForSelector('[data-action="restore"]');
  const [ch2] = await Promise.all([p2.waitForEvent('filechooser'), p2.click('[data-action="restore"]')]);
  await ch2.setFiles(backupFile);
  await p2.check('#imp-settings');
  await p2.click('.modal-actions button:has-text("Zusammenführen")');
  await p2.waitForSelector('.modal:has-text("Datensicherung eingespielt")');
  await p2.click('.modal-actions button');
  await p2.goto(BASE + '#/belege?typ=rechnung');
  assert(await p2.locator('.list-row').count() === 4, 'Import: 4 Rechnungen auf zweitem Gerät');
  await p2.locator('.list-row').first().click();
  await p2.waitForSelector('.paper img.p-logo', { timeout: 15000 });
  assert(true, 'Import: Logo erscheint auf festgeschriebener Rechnung');
  await p2.goto(BASE + '#/artikel');
  assert(await p2.locator('.list-row').count() === 2, 'Import: Artikelstamm übernommen');
  await ctx2.close();

  assert(problems.length === 0, 'Keine JavaScript-Fehler/CSP-Verstöße' + (problems.length ? ': ' + problems.join(' | ') : ''));
  await browser.close();
  return { offerPdf, labelPdf, rollPdf, pdfA, pdfB, xmlFileB, stornoPdf, kuPdf, zipFile, backupFile };
}

(async () => {
  const desktop = await run(null);
  const mobile = await run('iPhone 13');
  fs.writeFileSync(path.join(OUT, 'files.json'), JSON.stringify({ desktop, mobile }, null, 1));
  console.log('\nAlle E2E-Tests bestanden.');
})().catch((e) => { console.error(e); process.exit(1); });
