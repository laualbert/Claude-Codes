'use strict';
/*
 * Empfang von E-Rechnungen: liest XRechnung/ZUGFeRD (CII) und UBL (Invoice/CreditNote)
 * sowie die eingebettete XML aus ZUGFeRD-/Factur-X-PDFs und bereitet sie lesbar auf.
 */
(function (RA) {
  const kids = (el, name) => (el ? Array.from(el.children).filter((c) => c.localName === name) : []);
  function path(el, p) {
    let cur = el ? [el] : [];
    for (const seg of p.split('/')) {
      cur = cur.flatMap((e) => kids(e, seg));
      if (!cur.length) return [];
    }
    return cur;
  }
  const first = (el, p) => path(el, p)[0] || null;
  const txt = (el, p) => { const n = p ? first(el, p) : el; return n ? n.textContent.trim() : ''; };
  const attr = (el, p, a) => { const n = first(el, p); return n ? (n.getAttribute(a) || '') : ''; };
  const d102 = (s) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s);

  function ciiParty(p) {
    if (!p) return {};
    const regs = path(p, 'SpecifiedTaxRegistration/ID');
    const byScheme = (s) => { const r = regs.find((e) => e.getAttribute('schemeID') === s); return r ? r.textContent.trim() : ''; };
    return {
      id: txt(p, 'ID'), name: txt(p, 'Name'), description: txt(p, 'Description'), legal: txt(p, 'SpecifiedLegalOrganization/ID'),
      contact: txt(p, 'DefinedTradeContact/PersonName'), phone: txt(p, 'DefinedTradeContact/TelephoneUniversalCommunication/CompleteNumber'),
      email: txt(p, 'DefinedTradeContact/EmailURIUniversalCommunication/URIID'),
      street: txt(p, 'PostalTradeAddress/LineOne'), street2: txt(p, 'PostalTradeAddress/LineTwo'), zip: txt(p, 'PostalTradeAddress/PostcodeCode'),
      city: txt(p, 'PostalTradeAddress/CityName'), country: txt(p, 'PostalTradeAddress/CountryID'),
      eaddr: txt(p, 'URIUniversalCommunication/URIID'), vatId: byScheme('VA'), taxNo: byScheme('FC'),
    };
  }

  function parseCII(root) {
    const doc = first(root, 'ExchangedDocument');
    const tx = first(root, 'SupplyChainTradeTransaction');
    const agr = first(tx, 'ApplicableHeaderTradeAgreement');
    const del = first(tx, 'ApplicableHeaderTradeDelivery');
    const set = first(tx, 'ApplicableHeaderTradeSettlement');
    const sum = first(set, 'SpecifiedTradeSettlementHeaderMonetarySummation');
    return {
      syntax: 'UN/CEFACT CII',
      profile: txt(root, 'ExchangedDocumentContext/GuidelineSpecifiedDocumentContextParameter/ID'),
      number: txt(doc, 'ID'), typeCode: txt(doc, 'TypeCode'), date: d102(txt(doc, 'IssueDateTime/DateTimeString')),
      notes: path(doc, 'IncludedNote').map((n) => txt(n, 'Content')).filter(Boolean),
      buyerReference: txt(agr, 'BuyerReference'), orderRef: txt(agr, 'BuyerOrderReferencedDocument/IssuerAssignedID'),
      seller: ciiParty(first(agr, 'SellerTradeParty')), buyer: ciiParty(first(agr, 'BuyerTradeParty')),
      deliveryDate: d102(txt(del, 'ActualDeliverySupplyChainEvent/OccurrenceDateTime/DateTimeString')),
      period: { start: d102(txt(set, 'BillingSpecifiedPeriod/StartDateTime/DateTimeString')), end: d102(txt(set, 'BillingSpecifiedPeriod/EndDateTime/DateTimeString')) },
      currency: txt(set, 'InvoiceCurrencyCode'), paymentReference: txt(set, 'PaymentReference'),
      payments: path(set, 'SpecifiedTradeSettlementPaymentMeans').map((pm) => ({
        code: txt(pm, 'TypeCode'), info: txt(pm, 'Information'), iban: txt(pm, 'PayeePartyCreditorFinancialAccount/IBANID'),
        accountName: txt(pm, 'PayeePartyCreditorFinancialAccount/AccountName'), bic: txt(pm, 'PayeeSpecifiedCreditorFinancialInstitution/BICID'),
      })),
      terms: path(set, 'SpecifiedTradePaymentTerms').map((pt) => ({ text: txt(pt, 'Description'), due: d102(txt(pt, 'DueDateDateTime/DateTimeString')) })),
      vat: path(set, 'ApplicableTradeTax').map((t) => ({
        amount: txt(t, 'CalculatedAmount'), base: txt(t, 'BasisAmount'), cat: txt(t, 'CategoryCode'), rate: txt(t, 'RateApplicablePercent'),
        reason: txt(t, 'ExemptionReason'), reasonCode: txt(t, 'ExemptionReasonCode'),
      })),
      totals: {
        lines: txt(sum, 'LineTotalAmount'), charges: txt(sum, 'ChargeTotalAmount'), allowances: txt(sum, 'AllowanceTotalAmount'),
        taxBasis: txt(sum, 'TaxBasisTotalAmount'), tax: txt(sum, 'TaxTotalAmount'), grand: txt(sum, 'GrandTotalAmount'),
        prepaid: txt(sum, 'TotalPrepaidAmount'), due: txt(sum, 'DuePayableAmount'),
      },
      preceding: { number: txt(set, 'InvoiceReferencedDocument/IssuerAssignedID'), date: d102(txt(set, 'InvoiceReferencedDocument/FormattedIssueDateTime/DateTimeString')) },
      lines: path(tx, 'IncludedSupplyChainTradeLineItem').map((li) => ({
        id: txt(li, 'AssociatedDocumentLineDocument/LineID'), name: txt(li, 'SpecifiedTradeProduct/Name'), desc: txt(li, 'SpecifiedTradeProduct/Description'),
        qty: txt(li, 'SpecifiedLineTradeDelivery/BilledQuantity'), unit: attr(li, 'SpecifiedLineTradeDelivery/BilledQuantity', 'unitCode'),
        price: txt(li, 'SpecifiedLineTradeAgreement/NetPriceProductTradePrice/ChargeAmount'),
        net: txt(li, 'SpecifiedLineTradeSettlement/SpecifiedTradeSettlementLineMonetarySummation/LineTotalAmount'),
        cat: txt(li, 'SpecifiedLineTradeSettlement/ApplicableTradeTax/CategoryCode'), rate: txt(li, 'SpecifiedLineTradeSettlement/ApplicableTradeTax/RateApplicablePercent'),
      })),
    };
  }

  function ublParty(p) {
    if (!p) return {};
    const schemes = path(p, 'PartyTaxScheme');
    const vat = schemes.find((s) => txt(s, 'TaxScheme/ID') === 'VAT');
    const other = schemes.find((s) => txt(s, 'TaxScheme/ID') !== 'VAT');
    return {
      id: txt(p, 'PartyIdentification/ID'), name: txt(p, 'PartyName/Name') || txt(p, 'PartyLegalEntity/RegistrationName'),
      description: txt(p, 'PartyLegalEntity/CompanyLegalForm'), legal: txt(p, 'PartyLegalEntity/CompanyID'),
      contact: txt(p, 'Contact/Name'), phone: txt(p, 'Contact/Telephone'), email: txt(p, 'Contact/ElectronicMail'),
      street: txt(p, 'PostalAddress/StreetName'), street2: txt(p, 'PostalAddress/AdditionalStreetName'), zip: txt(p, 'PostalAddress/PostalZone'),
      city: txt(p, 'PostalAddress/CityName'), country: txt(p, 'PostalAddress/Country/IdentificationCode'),
      eaddr: txt(p, 'EndpointID'), vatId: vat ? txt(vat, 'CompanyID') : '', taxNo: other ? txt(other, 'CompanyID') : '',
    };
  }

  function parseUBL(root) {
    const credit = root.localName === 'CreditNote';
    const sum = first(root, 'LegalMonetaryTotal');
    const lines = path(root, credit ? 'CreditNoteLine' : 'InvoiceLine');
    return {
      syntax: credit ? 'UBL CreditNote' : 'UBL Invoice',
      profile: txt(root, 'CustomizationID'), number: txt(root, 'ID'),
      typeCode: txt(root, credit ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'), date: txt(root, 'IssueDate'),
      notes: path(root, 'Note').map((n) => n.textContent.trim()).filter(Boolean),
      buyerReference: txt(root, 'BuyerReference'), orderRef: txt(root, 'OrderReference/ID'),
      seller: ublParty(first(root, 'AccountingSupplierParty/Party')), buyer: ublParty(first(root, 'AccountingCustomerParty/Party')),
      deliveryDate: txt(root, 'Delivery/ActualDeliveryDate'),
      period: { start: txt(root, 'InvoicePeriod/StartDate'), end: txt(root, 'InvoicePeriod/EndDate') },
      currency: txt(root, 'DocumentCurrencyCode'), paymentReference: txt(root, 'PaymentMeans/PaymentID'),
      payments: path(root, 'PaymentMeans').map((pm) => ({
        code: txt(pm, 'PaymentMeansCode'), info: '', iban: txt(pm, 'PayeeFinancialAccount/ID'),
        accountName: txt(pm, 'PayeeFinancialAccount/Name'), bic: txt(pm, 'PayeeFinancialAccount/FinancialInstitutionBranch/ID'),
      })),
      terms: path(root, 'PaymentTerms').map((pt) => ({ text: txt(pt, 'Note'), due: txt(root, 'DueDate') })),
      vat: path(root, 'TaxTotal/TaxSubtotal').map((st) => ({
        base: txt(st, 'TaxableAmount'), amount: txt(st, 'TaxAmount'), cat: txt(st, 'TaxCategory/ID'), rate: txt(st, 'TaxCategory/Percent'),
        reason: txt(st, 'TaxCategory/TaxExemptionReason'), reasonCode: txt(st, 'TaxCategory/TaxExemptionReasonCode'),
      })),
      totals: {
        lines: txt(sum, 'LineExtensionAmount'), charges: txt(sum, 'ChargeTotalAmount'), allowances: txt(sum, 'AllowanceTotalAmount'),
        taxBasis: txt(sum, 'TaxExclusiveAmount'), tax: txt(first(root, 'TaxTotal'), 'TaxAmount'), grand: txt(sum, 'TaxInclusiveAmount'),
        prepaid: txt(sum, 'PrepaidAmount'), due: txt(sum, 'PayableAmount'),
      },
      preceding: { number: txt(root, 'BillingReference/InvoiceDocumentReference/ID'), date: txt(root, 'BillingReference/InvoiceDocumentReference/IssueDate') },
      lines: lines.map((l) => ({
        id: txt(l, 'ID'), name: txt(l, 'Item/Name'), desc: txt(l, 'Item/Description'),
        qty: txt(l, credit ? 'CreditedQuantity' : 'InvoicedQuantity'), unit: attr(l, credit ? 'CreditedQuantity' : 'InvoicedQuantity', 'unitCode'),
        price: txt(l, 'Price/PriceAmount'), net: txt(l, 'LineExtensionAmount'),
        cat: txt(l, 'Item/ClassifiedTaxCategory/ID'), rate: txt(l, 'Item/ClassifiedTaxCategory/Percent'),
      })),
    };
  }

  /** XML-Text -> normalisierte Rechnung (wirft bei unbekanntem Format). */
  function parseXml(xmlText) {
    const dom = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (dom.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist kein gültiges XML.');
    const root = dom.documentElement;
    let data;
    if (root.localName === 'CrossIndustryInvoice') data = parseCII(root);
    else if (root.localName === 'Invoice' || root.localName === 'CreditNote') data = parseUBL(root);
    else throw new Error(`Unbekanntes Format (<${root.localName}>). Unterstützt: XRechnung/ZUGFeRD (CII) und UBL.`);
    data.checks = plausibility(data);
    data.profileLabel = profileLabel(data.profile);
    return data;
  }

  function profileLabel(p) {
    if (!p) return 'unbekannt';
    if (/xrechnung/i.test(p)) return 'XRechnung' + ((/xrechnung_(\d+\.\d+)/i.exec(p) || [])[1] ? ' ' + /xrechnung_(\d+\.\d+)/i.exec(p)[1] : '');
    if (/peppol/i.test(p)) return 'Peppol BIS Billing';
    if (/extended/i.test(p)) return 'ZUGFeRD/Factur-X EXTENDED';
    if (/basicwl/i.test(p)) return 'ZUGFeRD/Factur-X BASIC WL (keine E-Rechnung im Sinne des UStG)';
    if (/minimum/i.test(p)) return 'ZUGFeRD/Factur-X MINIMUM (keine E-Rechnung im Sinne des UStG)';
    if (/basic/i.test(p)) return 'ZUGFeRD/Factur-X BASIC';
    if (p === 'urn:cen.eu:en16931:2017') return 'EN 16931 (ZUGFeRD/Factur-X COMFORT)';
    return p;
  }

  /** Rechnerische Plausibilität (keine vollständige Schematron-Prüfung). */
  function plausibility(d) {
    const M = RA.money;
    const out = [];
    const p = (s) => M.parseCanonical(s, 2);
    const lineSum = d.lines.reduce((s, l) => s + (p(l.net) || 0n), 0n);
    const tl = p(d.totals.lines);
    if (tl !== null) out.push({ ok: tl === lineSum, text: `Summe der Positionen (${M.fmtMoney(lineSum)}) = Positionssumme (${M.fmtMoney(tl)})` });
    const vatSum = d.vat.reduce((s, v) => s + (p(v.amount) || 0n), 0n);
    const tt = p(d.totals.tax);
    if (tt !== null) out.push({ ok: tt === vatSum, text: `Steuer je Satz (${M.fmtMoney(vatSum)}) = Steuer gesamt (${M.fmtMoney(tt)})` });
    const tb = p(d.totals.taxBasis);
    const gr = p(d.totals.grand);
    if (tb !== null && gr !== null && tt !== null) out.push({ ok: tb + tt === gr, text: `Netto + Steuer = Brutto (${M.fmtMoney(gr)})` });
    out.push({ ok: !!d.number, text: 'Rechnungsnummer vorhanden' });
    out.push({ ok: !!d.date, text: 'Rechnungsdatum vorhanden' });
    out.push({ ok: !!(d.seller.vatId || d.seller.taxNo), text: 'Steuernummer oder USt-IdNr. des Rechnungsstellers vorhanden' });
    out.push({ ok: !!(d.deliveryDate || d.period.start || d.notes.length), text: 'Leistungsdatum oder -zeitraum angegeben' });
    return out;
  }

  /** Sucht die eingebettete Rechnungs-XML in einem PDF (ZUGFeRD/Factur-X/XRechnung). */
  async function extractXmlFromPdf(bytes) {
    const PDFLib = globalThis.PDFLib;
    const { PDFDocument, PDFName, PDFDict, PDFArray, decodePDFRawStream } = PDFLib;
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const specs = [];
    const visit = (node, depth = 0) => {
      if (!(node instanceof PDFDict) || depth > 10) return;
      const names = node.lookup(PDFName.of('Names'));
      if (names instanceof PDFArray) for (let i = 0; i + 1 < names.size(); i += 2) specs.push(names.lookup(i + 1));
      const k = node.lookup(PDFName.of('Kids'));
      if (k instanceof PDFArray) for (let i = 0; i < k.size(); i++) visit(k.lookup(i), depth + 1);
    };
    const namesDict = pdf.catalog.lookup(PDFName.of('Names'));
    if (namesDict instanceof PDFDict) visit(namesDict.lookup(PDFName.of('EmbeddedFiles')));
    const af = pdf.catalog.lookup(PDFName.of('AF'));
    if (af instanceof PDFArray) for (let i = 0; i < af.size(); i++) specs.push(af.lookup(i));

    const files = [];
    for (const spec of specs) {
      if (!(spec instanceof PDFDict)) continue;
      const nm = spec.lookup(PDFName.of('UF')) || spec.lookup(PDFName.of('F'));
      const name = nm && nm.decodeText ? nm.decodeText() : 'anhang';
      const ef = spec.lookup(PDFName.of('EF'));
      if (!(ef instanceof PDFDict)) continue;
      const stream = ef.lookup(PDFName.of('F')) || ef.lookup(PDFName.of('UF'));
      if (!stream) continue;
      try {
        const data = decodePDFRawStream(stream).decode();
        if (!files.some((f) => f.name === name)) files.push({ name, data });
      } catch (e) { /* nicht lesbarer Anhang */ }
    }
    const preferred = ['factur-x.xml', 'zugferd-invoice.xml', 'xrechnung.xml', 'zugferd-invoice.xml'.toUpperCase()];
    const xml = files.find((f) => preferred.includes(f.name.toLowerCase())) ||
      files.find((f) => /\.xml$/i.test(f.name));
    return { xml: xml ? new TextDecoder().decode(xml.data) : null, name: xml ? xml.name : null, attachments: files.map((f) => f.name) };
  }

  const TYPE_CODES = { 380: 'Rechnung', 381: 'Gutschrift / Rechnungskorrektur', 384: 'Korrigierte Rechnung', 389: 'Gutschrift (Selbstfakturierung)', 326: 'Teilrechnung', 386: 'Vorauszahlungsrechnung', 875: 'Abschlagsrechnung (Bau)', 876: 'Teilschlussrechnung (Bau)', 877: 'Schlussrechnung (Bau)' };
  const PAYMENT_CODES = { 10: 'Bar', 30: 'Überweisung', 31: 'Überweisung', 42: 'Zahlung auf Bankkonto', 48: 'Karte', 49: 'Lastschrift', 57: 'Dauerauftrag', 58: 'SEPA-Überweisung', 59: 'SEPA-Lastschrift', 97: 'Verrechnung', ZZZ: 'Sonstige' };
  const VAT_CATS = { S: 'Normalsatz', Z: 'Nullsatz', E: 'Steuerfrei', AE: 'Reverse Charge', K: 'Innergemeinschaftliche Lieferung', G: 'Ausfuhr (Drittland)', O: 'Nicht steuerbar', L: 'Kanarische Inseln', M: 'Ceuta/Melilla' };

  RA.viewer = { parseXml, extractXmlFromPdf, plausibility, TYPE_CODES, PAYMENT_CODES, VAT_CATS };
})(globalThis.RA = globalThis.RA || {});
