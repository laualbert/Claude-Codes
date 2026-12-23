'use strict';
/* Beispieldaten (fiktiv) für Tests. */
const path = require('path');
const root = path.join(__dirname, '..', 'js');
for (const f of ['util', 'money', 'legal', 'calc', 'xml']) require(path.join(root, f + '.js'));
const RA = globalThis.RA;

const seller = {
  name: 'Muster Design GmbH', owner: '', street: 'Musterstraße 12', zip: '10115', city: 'Berlin', country: 'DE',
  phone: '+49 30 1234567', email: 'rechnung@muster-design.example', web: 'www.muster-design.example', contactName: 'Erika Muster',
  taxNumber: '27/123/45678', vatId: 'DE123456789', legalForm: 'gmbh', registerCourt: 'Amtsgericht Charlottenburg', registerNumber: 'HRB 123456 B',
  managingDirectors: 'Erika Muster', bankName: 'Musterbank', iban: 'DE02120300000000202051', bic: 'BYLADEM1001', accountHolder: 'Muster Design GmbH',
};
const sellerKU = {
  name: 'Max Mustermann Fotografie', street: 'Lindenweg 3', zip: '80331', city: 'München', country: 'DE',
  phone: '089 123456', email: 'max@foto.example', contactName: 'Max Mustermann', taxNumber: '143/123/45678', vatId: '',
  legalForm: 'kleingewerbe', iban: 'DE02120300000000202051', bic: '', accountHolder: 'Max Mustermann',
};
const buyerDE = { number: 'K-0001', type: 'b2b', name: 'Beispiel AG', contact: 'Einkauf', street: 'Hauptstraße 5', zip: '20095', city: 'Hamburg', country: 'DE', email: 'einkauf@beispiel.example', vatId: 'DE987654321' };
const buyerPriv = { number: 'K-0002', type: 'b2c', name: 'Anna Beispiel', street: 'Gartenweg 7', zip: '50667', city: 'Köln', country: 'DE', email: '' };
const buyerAT = { number: 'K-0003', type: 'b2b', name: 'Alpen Consulting GmbH', street: 'Ringstraße 1', zip: '1010', city: 'Wien', country: 'AT', email: 'office@alpen.example', vatId: 'ATU12345678' };
const buyerFR = { number: 'K-0004', type: 'b2b', name: 'Société Exemple SARL', street: '12 Rue de Rivoli', zip: '75001', city: 'Paris', country: 'FR', email: 'compta@exemple.example', vatId: 'FR12345678901' };
const buyerCH = { number: 'K-0005', type: 'b2b', name: 'Helvetia Handels AG', street: 'Bahnhofstrasse 10', zip: '8001', city: 'Zürich', country: 'CH', email: 'info@helvetia.example', vatId: '' };
const buyerUS = { number: 'K-0006', type: 'b2b', name: 'Example Inc.', street: '1 Market St', zip: '94105', city: 'San Francisco', country: 'US', email: 'ap@example.com', vatId: '' };
const buyerGov = { number: 'K-0007', type: 'b2g', name: 'Stadt Musterhausen', contact: 'Kämmerei', street: 'Rathausplatz 1', zip: '12345', city: 'Musterhausen', country: 'DE', email: 'kaemmerei@musterhausen.example', leitwegId: '04011000-12345-34' };

const baseInv = (over) => Object.assign({
  id: 'x1', kind: 'invoice', status: 'final', number: 'RE-2027-0001', date: '2027-01-15', serviceMode: 'date', serviceDate: '2027-01-10',
  taxMode: 'standard', paymentMeans: 'transfer', paymentDays: '14', skontoPercent: '', skontoDays: '', orderRef: '', notes: '',
  items: [
    { name: 'Webdesign Startseite', details: 'Konzept, Gestaltung & Umsetzung', quantity: '12.5', unit: 'HUR', price: '85', taxRate: '19' },
    { name: 'Fachbuch „Gestaltung“', details: '', quantity: '2', unit: 'H87', price: '24.9', taxRate: '7' },
  ],
}, over);

const scenarios = {
  standard: { inv: baseInv({ skontoPercent: '2', skontoDays: '10', orderRef: 'PO-4711' }), seller, buyer: buyerDE },
  kleinunternehmer: { inv: baseInv({ number: 'RE-2027-0002', taxMode: 'kleinunternehmer', items: [{ name: 'Fotoshooting', details: '2 Stunden inkl. Bildbearbeitung', quantity: '1', unit: 'LS', price: '350', taxRate: '0' }] }), seller: sellerKU, buyer: Object.assign({}, buyerPriv, { email: 'anna@beispiel.example' }) },
  eu_service: { inv: baseInv({ number: 'RE-2027-0003', taxMode: 'eu_service', items: [{ name: 'Beratung', quantity: '8', unit: 'HUR', price: '120', taxRate: '0' }] }), seller, buyer: buyerAT },
  eu_goods: { inv: baseInv({ number: 'RE-2027-0004', taxMode: 'eu_goods', items: [{ name: 'Druckerzeugnisse', quantity: '500', unit: 'H87', price: '1.25', taxRate: '0' }] }), seller, buyer: buyerFR },
  export: { inv: baseInv({ number: 'RE-2027-0005', taxMode: 'export', items: [{ name: 'Messestand-Elemente', quantity: '3', unit: 'H87', price: '450', taxRate: '0' }] }), seller, buyer: buyerCH },
  non_taxable: { inv: baseInv({ number: 'RE-2027-0006', taxMode: 'non_taxable', items: [{ name: 'UX-Workshop (remote)', quantity: '2', unit: 'DAY', price: '900', taxRate: '0' }] }), seller, buyer: buyerUS },
  exempt: { inv: baseInv({ number: 'RE-2027-0007', taxMode: 'exempt', exemptReason: 'Steuerfrei gemäß § 4 Nr. 21 UStG (Unterrichtsleistung)', serviceMode: 'period', serviceStart: '2027-01-01', serviceEnd: '2027-01-31', items: [{ name: 'Kursgebühr Januar', quantity: '1', unit: 'MON', price: '240', taxRate: '0' }] }), seller, buyer: buyerPriv },
  reverse_13b: { inv: baseInv({ number: 'RE-2027-0008', taxMode: 'reverse_13b', items: [{ name: 'Trockenbauarbeiten', quantity: '40', unit: 'MTK', price: '38.5', taxRate: '0' }] }), seller, buyer: buyerDE },
  cash_zero: { inv: baseInv({ number: 'RE-2027-0009', paymentMeans: 'cash', items: [{ name: 'PV-Modul (Nullsteuersatz)', quantity: '4', unit: 'H87', price: '189.99', taxRate: '0' }, { name: 'Montagematerial', quantity: '1', unit: 'SET', price: '49.5', taxRate: '19' }] }), seller, buyer: buyerPriv },
  gov: { inv: baseInv({ number: 'RE-2027-0010', serviceMode: 'period', serviceStart: '2027-01-01', serviceEnd: '2027-01-14', items: [{ name: 'Wartung Webportal', quantity: '1', unit: 'LS', price: '1500', taxRate: '19' }, { name: 'Rabatt', quantity: '-1', unit: 'LS', price: '100', taxRate: '19' }] }), seller, buyer: buyerGov },
  storno: { inv: baseInv({ number: 'RE-2027-0011', kind: 'cancellation', cancels: { number: 'RE-2027-0001', date: '2027-01-15' }, date: '2027-01-20' }), seller, buyer: buyerDE },
};

module.exports = { RA, scenarios, seller, sellerKU, buyerDE, buyerPriv, baseInv };
