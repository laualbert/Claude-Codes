'use strict';
/* Unit-Tests: `node --test tests/` (Node 18+). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { RA, scenarios, baseInv, seller, sellerKU, buyerDE, buyerPriv } = require('./fixtures.js');
require(path.join(__dirname, '..', 'js', 'zip.js'));

const M = RA.money;
const L = RA.legal;
const C = RA.calc;
const X = RA.xml;
const U = RA.util;

test('Eingaben im deutschen Format', () => {
  assert.equal(M.parseInput('1.234,56', 2), 123456n);
  assert.equal(M.parseInput('1234,5', 2), 123450n);
  assert.equal(M.parseInput('12.5', 2), 1250n);
  assert.equal(M.parseInput('1.234', 2), 123400n); // Tausenderpunkt
  assert.equal(M.parseInput('0.125', 4), 1250n);
  assert.equal(M.parseInput('-3', 2), -300n);
  assert.equal(M.parseInput('−2,5', 4), -25000n);
  assert.equal(M.parseInput('85 €', 2), 8500n);
  assert.equal(M.parseInput('1,2,3', 2), null);
  assert.equal(M.parseInput('abc', 2), null);
  assert.equal(M.parseInput('', 2), null);
  assert.equal(M.parseInput('2,345', 2), 235n); // kaufmännisch gerundet
});

test('Kanonisches Format und Formatierung', () => {
  assert.equal(M.toCanonical(125000n, 4), '12.5');
  assert.equal(M.toCanonical(-300n, 2), '-3');
  assert.equal(M.parseCanonical('1.125', 4), 11250n); // kein Tausenderpunkt im kanonischen Format
  assert.equal(M.toFixed(123456n, 2, 2), '1234.56');
  assert.equal(M.format(123456789n, 2), '1.234.567,89');
  assert.equal(M.fmtMoney(-5n), '-0,05\u00a0€');
  assert.equal(M.fmtQty(15000n), '1,5');
  assert.equal(M.fmtPrice(850000n), '85,00');
  assert.equal(M.fmtPrice(1250n), '0,125');
});

test('Kaufmännisches Runden (halbe Cent vom Nullpunkt weg)', () => {
  assert.equal(M.rescale(12345n, 3, 2), 1235n);
  assert.equal(M.rescale(-12345n, 3, 2), -1235n);
  assert.equal(M.rescale(12344n, 3, 2), 1234n);
  assert.equal(M.percentOf(106250n, 1900n), 20188n); // 1062,50 × 19 % = 201,875 -> 201,88
});

test('Rechnungssummen nach EN 16931 (Steuer je Steuersatz)', () => {
  const t = C.computeInvoice(scenarios.standard.inv);
  assert.equal(t.net, 111230n);
  assert.equal(t.breakdown.length, 2);
  assert.deepEqual(t.breakdown.map((g) => [g.cat, g.rate, g.base, g.tax]), [['S', 1900n, 106250n, 20188n], ['S', 700n, 4980n, 349n]]);
  assert.equal(t.tax, 20537n);
  assert.equal(t.gross, 131767n);
  assert.equal(t.dueDate, '2027-01-29');
  assert.equal(t.skonto.amount, 2635n);
  assert.equal(t.skonto.payable, 129132n);
  // Rabattzeile mit negativer Menge
  const gov = C.computeInvoice(scenarios.gov.inv);
  assert.equal(gov.net, 140000n);
  assert.equal(gov.tax, 26600n);
  // Kleinunternehmer: keine Steuer, Kategorie E
  const ku = C.computeInvoice(scenarios.kleinunternehmer.inv);
  assert.equal(ku.tax, 0n);
  assert.equal(ku.breakdown[0].cat, 'E');
});

test('Pflichtangaben-Prüfung: vollständige Rechnung ohne Fehler', () => {
  const s = scenarios.standard;
  const v = L.validateInvoice(s.inv, { settings: { company: s.seller, tax: {} }, customer: s.buyer, totals: C.computeInvoice(s.inv) });
  assert.deepEqual(v.errors, []);
});

test('Pflichtangaben-Prüfung erkennt fehlende Angaben', () => {
  const inv = baseInv({ items: [{ name: '', quantity: '0', unit: 'H87', price: '-5', taxRate: '16' }], serviceDate: '' });
  const v = L.validateInvoice(inv, { settings: { company: { name: 'X' }, tax: {} }, customer: null, totals: C.computeInvoice(inv) });
  const text = v.errors.map((e) => e.msg).join('\n');
  for (const needle of ['Anschrift des Rechnungsstellers', 'Steuernummer oder USt-IdNr.', 'Kunden auswählen', 'Leistungsdatum', 'Bezeichnung', 'Menge', 'negativ', 'Steuersatz']) {
    assert.ok(text.includes(needle), 'erwartet: ' + needle);
  }
});

test('Steuerfälle: Reverse Charge braucht beide USt-IdNrn.', () => {
  const inv = baseInv({ taxMode: 'eu_service' });
  const v = L.validateInvoice(inv, { settings: { company: Object.assign({}, seller, { vatId: '' }), tax: {} }, customer: Object.assign({}, buyerDE, { vatId: '', country: 'AT' }), totals: C.computeInvoice(inv) });
  const text = v.errors.map((e) => e.msg).join('\n');
  assert.ok(text.includes('Ihre USt-IdNr. Pflicht'));
  assert.ok(text.includes('USt-IdNr. des Kunden Pflicht'));
  const v2 = L.validateInvoice(inv, { settings: { company: seller, tax: {} }, customer: buyerDE, totals: C.computeInvoice(inv) });
  assert.ok(v2.errors.some((e) => e.msg.includes('anderen EU-Land')));
});

test('Kleinunternehmer: Warnung bei ausgewiesener Steuer (§ 14c UStG)', () => {
  const inv = baseInv();
  const v = L.validateInvoice(inv, { settings: { company: sellerKU, tax: { kleinunternehmer: true } }, customer: buyerPriv, totals: C.computeInvoice(inv) });
  assert.ok(v.warnings.some((w) => w.msg.includes('§ 14c')));
});

test('Kleinbetragsrechnung (≤ 250 € brutto) erlaubt fehlende Kundenanschrift', () => {
  const inv = baseInv({ items: [{ name: 'Kleinteil', quantity: '1', unit: 'H87', price: '50', taxRate: '19' }] });
  const v = L.validateInvoice(inv, { settings: { company: seller, tax: {} }, customer: { name: 'Barverkauf', country: 'DE', type: 'b2c' }, totals: C.computeInvoice(inv) });
  assert.equal(v.smallInvoice, true);
  assert.ok(!v.errors.some((e) => e.field === 'customer.address'));
});

test('IBAN-, USt-IdNr.- und Steuernummer-Prüfung', () => {
  assert.equal(L.isValidIban('DE02 1203 0000 0000 2020 51'), true);
  assert.equal(L.isValidIban('DE02120300000000202052'), false);
  assert.equal(L.isValidVatId('DE123456789'), true);
  assert.equal(L.isValidVatId('DE12345678'), false);
  assert.equal(L.isValidVatId('ATU12345678'), true);
  assert.equal(L.isValidTaxNumber('27/123/45678'), true);
  assert.equal(L.isValidTaxNumber('123'), false);
  assert.equal(L.isValidLeitwegId('04011000-12345-34'), true);
});

test('E-Rechnungs-Hinweise je nach Jahr', () => {
  assert.match(L.eInvoiceStatus('2026-12-23').title, /Übergangsphase/);
  assert.match(L.eInvoiceStatus('2027-03-01').title, /800\.000/);
  assert.match(L.eInvoiceStatus('2028-01-01').title, /alle/);
});

test('CII-XML: Profile, Steuerkategorien, Skonto, Escaping', () => {
  const s = scenarios.standard;
  const doc = { inv: s.inv, seller: s.seller, buyer: s.buyer, totals: C.computeInvoice(s.inv) };
  const zf = X.buildCII(doc, 'zugferd');
  const xr = X.buildCII(doc, 'xrechnung');
  assert.ok(zf.includes('<ram:ID>urn:cen.eu:en16931:2017</ram:ID>'));
  assert.ok(xr.includes('xrechnung_3.0'));
  assert.ok(zf.includes('<ram:GrandTotalAmount>1317.67</ram:GrandTotalAmount>'));
  assert.ok(zf.includes('#SKONTO#TAGE=10#PROZENT=2.00#\n'));
  assert.ok(zf.includes('Gestaltung &amp; Umsetzung'));
  const evil = X.escape('<b onload="x">&\u0001');
  assert.equal(evil, '&lt;b onload=&quot;x&quot;&gt;&amp;');
  const ku = scenarios.kleinunternehmer;
  const kuXml = X.buildCII({ inv: ku.inv, seller: ku.seller, buyer: ku.buyer, totals: C.computeInvoice(ku.inv) }, 'zugferd');
  assert.ok(kuXml.includes('<ram:CategoryCode>E</ram:CategoryCode>'));
  assert.ok(kuXml.includes('§ 19 UStG'));
  assert.ok(/<ram:SellerTradeParty><ram:ID>143\/123\/45678<\/ram:ID>/.test(kuXml), 'BT-29 für BR-CO-26 ohne USt-IdNr.');
  const st = scenarios.storno;
  const stXml = X.buildCII({ inv: st.inv, seller: st.seller, buyer: st.buyer, totals: C.computeInvoice(st.inv) }, 'xrechnung');
  assert.ok(stXml.includes('<ram:TypeCode>381</ram:TypeCode>'));
  assert.ok(stXml.includes('<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>RE-2027-0001</ram:IssuerAssignedID>'));
  const nt = scenarios.non_taxable;
  const ntXml = X.buildCII({ inv: nt.inv, seller: nt.seller, buyer: nt.buyer, totals: C.computeInvoice(nt.inv) }, 'xrechnung');
  assert.ok(!ntXml.includes('schemeID="VA"'), 'Kategorie O ohne USt-IdNrn. (BR-O-2)');
});

test('SHA-256 (Fallback) und kanonisches JSON', async () => {
  assert.equal(U.sha256Sync(U.utf8('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await U.sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(U.canonicalJSON({ b: 1, a: [2, { d: null, c: 'x' }] }), '{"a":[2,{"c":"x","d":null}],"b":1}');
});

test('Datumsfunktionen', () => {
  assert.equal(U.addDays('2026-12-23', 14), '2027-01-06');
  assert.equal(U.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(U.fmtDate('2027-01-06'), '06.01.2027');
  assert.equal(U.isISODate('2027-02-30'), false);
  assert.equal(U.daysBetween('2027-01-01', '2027-07-03'), 183);
});

test('ZIP-Archiv: Struktur und CRC32', () => {
  assert.equal(RA.zip.crc32(U.utf8('123456789')), 0xcbf43926);
  const z = RA.zip.create([{ name: 'a.txt', data: 'Hallo' }, { name: 'ordner/ä.xml', data: '<x/>' }]);
  assert.equal(String.fromCharCode(z[0], z[1]), 'PK');
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(z.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(z.length - 22 + 10, true), 2);
});

/* ---------- Kern: Belegarten, Nummernkreise, Umwandlung ---------- */
require(path.join(__dirname, '..', 'js', 'core.js'));
const K = RA.core;

function freshState() {
  K.state.settings = K.mergeDefaults({ company: Object.assign({}, seller), tax: { kleinunternehmer: false } });
  K.state.customers = [Object.assign({ id: 'c1' }, buyerDE)];
  K.state.docs = [];
  K.state.articles = [];
  K.state.meta = {};
  K.state.log = [];
  const mem = new RA.store.MemoryBackend();
  K.state.db = mem;
  return K.state;
}
require(path.join(__dirname, '..', 'js', 'store.js'));

test('Nummernkreise je Belegart (RE / AN / AB) und Gerätekürzel', async () => {
  const st = freshState();
  assert.equal(K.nextNumberPreview('invoice', '2027-03-01'), 'RE-2027-0001');
  assert.equal(K.nextNumberPreview('offer', '2027-03-01'), 'AN-2027-0001');
  assert.equal(K.nextNumberPreview('order', '2027-03-01'), 'AB-2027-0001');
  st.settings.invoice.deviceCode = 'M';
  assert.equal(K.nextNumberPreview('invoice', '2027-03-01'), 'RE-2027-M-0001');
  const d = K.newDraft('offer', { date: '2027-03-01' });
  assert.equal(await K.assignNumber(d), 'AN-2027-M-0001');
  assert.equal(K.nextNumberPreview('offer', '2027-03-01'), 'AN-2027-M-0002');
  assert.equal(K.nextNumberPreview('invoice', '2027-03-01'), 'RE-2027-M-0001', 'Rechnungszähler unabhängig');
});

test('Angebot → Auftrag → Rechnung: Verknüpfung, Status, Prüfsumme', async () => {
  freshState();
  const offer = K.newDraft('offer', { customerId: 'c1', items: [K.newItem({ name: 'Gravur', quantity: '20', price: '12.5', articleNo: 'A-0001' })] });
  K.state.docs.push(offer);
  await K.finalize(offer);
  assert.equal(offer.status, 'final');
  assert.equal(K.docStatus(offer, offer.date).label, 'Offen');
  const order = K.deriveDraft(offer, 'order');
  assert.equal(order.source.number, offer.number);
  assert.ok(order.deadline, 'Fertigstellungstermin vorbelegt');
  K.state.docs.push(order);
  await K.finalize(order);
  assert.equal(offer.status, 'accepted', 'Angebot wird beim Umwandeln angenommen');
  assert.equal(K.docStatus(order, order.date).label, 'Bestätigt');
  order.production = { [order.items[0].id]: 'done' };
  assert.equal(K.docStatus(order, order.date).label, 'Fertig');
  order.deliveredAt = '2027-03-05';
  const inv = K.deriveDraft(order, 'invoice');
  assert.equal(inv.serviceDate, '2027-03-05', 'Lieferdatum wird Leistungsdatum');
  assert.equal(inv.items[0].articleNo, 'A-0001');
  K.state.docs.push(inv);
  await K.finalize(inv);
  assert.ok(order.invoicedAt);
  assert.equal(await K.verifyIntegrity(inv), true);
  order.production = { [order.items[0].id]: 'open' }; // Produktionsstatus ist veränderlich ...
  assert.equal(await K.verifyIntegrity(order), true, '... und ändert die Prüfsumme nicht');
  inv.items[0].price = '99';
  assert.equal(await K.verifyIntegrity(inv), false, 'Manipulation wird erkannt');
  const xml = RA.xml.buildCII(K.docFor(Object.assign({}, inv, { items: K.clone(order.items) })), 'zugferd');
  assert.ok(xml.includes(`<ram:SellerOrderReferencedDocument><ram:IssuerAssignedID>${order.number}</ram:IssuerAssignedID>`));
});

test('Angebot und Auftrag: leichtere Prüfung, Bindefrist', () => {
  freshState();
  const offer = K.newDraft('offer', { customerId: 'c1', validUntil: '', items: [K.newItem({ name: 'X', price: '10' })] });
  const v = K.validationFor(offer);
  assert.deepEqual(v.errors, []);
  assert.ok(v.warnings.some((w) => w.msg.includes('Bindefrist')));
  offer.validUntil = '2000-01-01';
  assert.ok(K.validationFor(offer).errors.some((e) => e.msg.includes('Gültig bis')));
});

test('E-Mail-Texte aus Vorlagen', async () => {
  freshState();
  const offer = K.newDraft('offer', { customerId: 'c1', date: '2027-03-01', validUntil: '2027-03-31', items: [K.newItem({ name: 'X', price: '100', taxRate: '19' })] });
  K.state.docs.push(offer);
  await K.finalize(offer);
  const m = K.mailTexts(offer);
  assert.equal(m.to, 'einkauf@beispiel.example');
  assert.ok(m.subject.startsWith('Angebot AN-2027-0001'));
  assert.ok(m.body.includes('119,00') && m.body.includes('31.03.2027'));
});

test('Voreinstellung: Kleingewerbe ohne Mehrwertsteuer, Design-Werte werden geprüft', () => {
  const d = K.mergeDefaults(null);
  assert.equal(d.company.legalForm, 'kleingewerbe');
  assert.equal(d.tax.kleinunternehmer, true);
  assert.equal(K.mergeDefaults({ company: { legalForm: 'einzel' } }).company.legalForm, 'kleingewerbe', 'alte Rechtsform wird übernommen');
  const bad = K.mergeDefaults({ design: { accent: 'red;}', font: 'comic', logoPos: 'top', logoSize: 'XXL' } });
  assert.deepEqual([bad.design.accent, bad.design.font, bad.design.logoPos, bad.design.logoSize], ['#1f4e79', 'sans', 'right', 'M']);
  assert.equal(K.mergeDefaults({ invoice: { accent: '#8a1c2b' } }).design.accent, '#8a1c2b', 'alte Akzentfarbe wird übernommen');
});

test('Rechtsformzusatz passt zur Rechtsform', () => {
  assert.match(L.legalFormIssue({ legalForm: 'kleingewerbe', name: 'Laserwerk Mustermann e.K.' }), /Handelsregister/);
  assert.equal(L.legalFormIssue({ legalForm: 'kleingewerbe', name: 'Laserwerk – Max Mustermann' }), '');
  assert.match(L.legalFormIssue({ legalForm: 'gmbh', name: 'Muster Design' }), /GmbH/);
  assert.equal(L.legalFormIssue({ legalForm: 'gmbh', name: 'Muster Design GmbH' }), '');
});

test('Farbkontrast (WCAG) und Mischfarben', () => {
  assert.ok(U.contrastRatio('#000000', '#ffffff') > 20);
  assert.ok(U.contrastRatio('#ffff66', '#ffffff') < 3);
  assert.equal(U.mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('Logo wird nur einmal gespeichert, bleibt prüfbar und kommt mit der Datensicherung mit', async () => {
  const st = freshState();
  const logo = 'data:image/png;base64,' + 'iVBORw0KGgo'.repeat(400);
  st.settings.company.logo = logo;
  const a = K.newDraft('invoice', { customerId: 'c1', items: [K.newItem({ name: 'Gravur', quantity: '1', price: '10' })] });
  const b = K.newDraft('invoice', { customerId: 'c1', items: [K.newItem({ name: 'Gravur', quantity: '2', price: '10' })] });
  st.docs.push(a, b);
  await K.finalize(a);
  await K.finalize(b);
  assert.equal(a.layout.logo, undefined, 'kein Bild im Beleg selbst');
  assert.match(a.layout.logoRef, /^logo:[0-9a-f]{64}$/);
  assert.equal(a.layout.logoRef, b.layout.logoRef, 'gleiches Logo, ein Eintrag');
  assert.equal(Object.keys(st.meta).filter((k) => k.startsWith('logo:')).length, 1);
  assert.equal(K.layoutFor(a).logo, logo, 'Logo wird beim Anzeigen aufgelöst');
  st.settings.company.logo = '';
  assert.equal(K.layoutFor(a).logo, logo, 'späteres Entfernen ändert festgeschriebene Belege nicht');
  assert.equal(await K.verifyIntegrity(a), true);

  // Datensicherung: Einspielen (Zusammenführen) in einen leeren Bestand
  const backup = JSON.parse(JSON.stringify(K.backupData()));
  backup.meta.push({ id: 'logo:' + 'f'.repeat(64), value: 'javascript:alert(1)' });
  freshState();
  await K.applyBackup(backup, { mode: 'merge', settings: true });
  const a2 = K.docById(a.id);
  assert.equal(K.layoutFor(a2).logo, logo, 'Logo kommt beim Zusammenführen mit');
  assert.equal(await K.verifyIntegrity(a2), true);
  assert.equal(K.state.meta['logo:' + 'f'.repeat(64)], undefined, 'ungültige Logo-Einträge werden verworfen');

  // Ersetzen-Modus (load() öffnet den Speicher neu – hier denselben Testspeicher)
  const mem = freshState().db;
  const open = RA.store.open;
  RA.store.open = async () => mem;
  try { await K.applyBackup(backup, { mode: 'replace' }); } finally { RA.store.open = open; }
  assert.equal(K.layoutFor(K.docById(b.id)).logo, logo);
  assert.equal(K.state.meta['logo:' + 'f'.repeat(64)], undefined);

  // Manipuliertes Logo wird erkannt
  K.state.meta[a.layout.logoRef] = 'data:image/png;base64,AAAA';
  assert.equal(await K.verifyIntegrity(K.docById(a.id)), false);
});
