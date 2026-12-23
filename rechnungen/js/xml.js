'use strict';
/*
 * Erzeugt E-Rechnungen im UN/CEFACT-CII-Format (Cross Industry Invoice D16B):
 *  - profile 'zugferd'   -> ZUGFeRD 2.x / Factur-X, Profil EN 16931 (eingebettet ins PDF)
 *  - profile 'xrechnung' -> XRechnung 3.0 (CIUS der KoSIT, für öffentliche Auftraggeber)
 */
(function (RA) {
  const GUIDELINE = {
    zugferd: 'urn:cen.eu:en16931:2017',
    xrechnung: 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0',
  };
  const BUSINESS_PROCESS = 'urn:fdc:peppol.eu:2017:poacc:billing:01.0';

  /** XML-Text maskieren und in XML 1.0 unzulässige Zeichen entfernen. */
  function x(value) {
    return String(value === null || value === undefined ? '' : value)
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  const el = (name, value, attrs) => {
    if (value === null || value === undefined || value === '') return '';
    const a = attrs ? Object.entries(attrs).filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => ` ${k}="${x(v)}"`).join('') : '';
    return `<${name}${a}>${x(value)}</${name}>`;
  };
  const wrap = (name, inner) => (inner ? `<${name}>${inner}</${name}>` : '');
  const date102 = (iso) => `<udt:DateTimeString format="102">${RA.util.isoTo102(iso)}</udt:DateTimeString>`;

  function address(p) {
    return wrap('ram:PostalTradeAddress',
      el('ram:PostcodeCode', p.zip) + el('ram:LineOne', p.street) + el('ram:LineTwo', p.street2) +
      el('ram:CityName', p.city) + el('ram:CountryID', p.country || 'DE'));
  }

  /** Text für BT-33 (weitere rechtliche Angaben, z. B. Handelsregister, Geschäftsführung). */
  function legalInfo(c) {
    const parts = [];
    if (c.registerCourt || c.registerNumber) parts.push(['Registergericht', [c.registerCourt, c.registerNumber].filter(Boolean).join(' ')].join(': '));
    if (c.managingDirectors) parts.push('Geschäftsführung: ' + c.managingDirectors);
    return parts.join(', ');
  }

  function buyerReference(inv, buyer) {
    return (buyer.leitwegId || '').trim() || (inv.buyerReference || '').trim() || (inv.orderRef || '').trim() || buyer.number || 'Keine Angabe';
  }

  /** Zahlungsbedingungen als Text (BT-20), inkl. maschinenlesbarem Skonto nach XRechnung-Konvention. */
  function paymentTermsText(inv, t) {
    const M = RA.money;
    const U = RA.util;
    if (inv.kind === 'cancellation') return 'Erstattung bzw. Verrechnung des Betrags mit offenen Forderungen.';
    let s = '';
    if (t.skonto) {
      s += `#SKONTO#TAGE=${t.skonto.days}#PROZENT=${M.toFixed(t.skonto.percent, 2, 2)}#\n`;
    }
    const pm = inv.paymentMeans;
    if (pm === 'cash') s += 'Barzahlung';
    else if (t.paymentDays === 0) s += `Zahlbar sofort ohne Abzug (bis ${U.fmtDate(t.dueDate)}).`;
    else s += `Zahlbar innerhalb von ${t.paymentDays} Tagen ohne Abzug bis ${U.fmtDate(t.dueDate)}.`;
    if (t.skonto) s += ` Bei Zahlung bis ${U.fmtDate(t.skonto.date)} ${M.fmtPercent(t.skonto.percent)} % Skonto (Zahlbetrag ${M.fmtMoney(t.skonto.payable)}).`;
    return s;
  }

  /**
   * @param {object} doc  { inv, seller, buyer, totals }
   * @param {string} profile 'zugferd' | 'xrechnung'
   */
  function buildCII(doc, profile = 'zugferd') {
    const { inv, seller: c, buyer: b, totals: t } = doc;
    const M = RA.money;
    const L = RA.legal;
    const mode = L.TAX_MODES[inv.taxMode] || L.TAX_MODES.standard;
    const notSubject = mode.cat === 'O';
    const typeCode = inv.kind === 'cancellation' ? '381' : '380';
    const amt = (v) => M.toFixed(v, 2, 2);
    const reasonText = L.taxNote(inv);

    let out = '<?xml version="1.0" encoding="UTF-8"?>\n';
    out += '<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"' +
      ' xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"' +
      ' xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100"' +
      ' xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"' +
      ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n';

    out += '<rsm:ExchangedDocumentContext>' +
      `<ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>${BUSINESS_PROCESS}</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>` +
      `<ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>${GUIDELINE[profile]}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>` +
      '</rsm:ExchangedDocumentContext>\n';

    // Kopf
    const notes = [];
    if (inv.kind === 'cancellation' && inv.cancels) {
      notes.push(['AAI', `Stornorechnung zu Rechnung Nr. ${inv.cancels.number} vom ${RA.util.fmtDate(inv.cancels.date)}.`]);
    }
    if (reasonText) notes.push(['TXD', reasonText]);
    if (inv.propertyRelated) notes.push(['REG', RA.legal.PROPERTY_NOTE]);
    if (inv.notes) notes.push(['AAI', inv.notes]);
    out += '<rsm:ExchangedDocument>' + el('ram:ID', inv.number || 'ENTWURF') + el('ram:TypeCode', typeCode) +
      `<ram:IssueDateTime>${date102(inv.date)}</ram:IssueDateTime>` +
      notes.map(([code, text]) => `<ram:IncludedNote>${el('ram:Content', text)}${el('ram:SubjectCode', code)}</ram:IncludedNote>`).join('') +
      '</rsm:ExchangedDocument>\n';

    out += '<rsm:SupplyChainTradeTransaction>\n';

    // Positionen
    for (const l of t.lines) {
      const it = l.item;
      const lineTax = '<ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode>' + el('ram:CategoryCode', l.cat) +
        (notSubject ? '' : el('ram:RateApplicablePercent', M.toCanonical(l.rate, 2))) + '</ram:ApplicableTradeTax>';
      out += '<ram:IncludedSupplyChainTradeLineItem>' +
        `<ram:AssociatedDocumentLineDocument>${el('ram:LineID', String(l.index))}</ram:AssociatedDocumentLineDocument>` +
        `<ram:SpecifiedTradeProduct>${el('ram:SellerAssignedID', (it.articleNo || '').trim())}${el('ram:Name', (it.name || '').trim())}${el('ram:Description', (it.details || '').trim())}</ram:SpecifiedTradeProduct>` +
        `<ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice>${el('ram:ChargeAmount', M.toCanonical(l.price, 4, 2))}</ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>` +
        `<ram:SpecifiedLineTradeDelivery>${el('ram:BilledQuantity', M.toCanonical(l.qty, 4), { unitCode: it.unit || 'H87' })}</ram:SpecifiedLineTradeDelivery>` +
        `<ram:SpecifiedLineTradeSettlement>${lineTax}<ram:SpecifiedTradeSettlementLineMonetarySummation>${el('ram:LineTotalAmount', amt(l.net))}</ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement>` +
        '</ram:IncludedSupplyChainTradeLineItem>\n';
    }

    // Vereinbarung: Verkäufer / Käufer
    const sellerVat = !notSubject && c.vatId ? L.normalizeVatId(c.vatId) : '';
    const buyerVat = !notSubject && b.vatId ? L.normalizeVatId(b.vatId) : '';
    const sellerTax = (sellerVat ? el('ram:ID', sellerVat, { schemeID: 'VA' }) : '');
    const sellerFc = c.taxNumber ? el('ram:ID', c.taxNumber.trim(), { schemeID: 'FC' }) : '';
    const sellerContact = wrap('ram:DefinedTradeContact',
      el('ram:PersonName', c.contactName || c.owner || c.name) +
      wrap('ram:TelephoneUniversalCommunication', el('ram:CompleteNumber', c.phone)) +
      wrap('ram:EmailURIUniversalCommunication', el('ram:URIID', c.email)));
    // BT-29: Kennung des Verkäufers, damit Rechnungen ohne USt-IdNr. eindeutig zuordenbar sind (BR-CO-26)
    const sellerId = !sellerVat ? el('ram:ID', c.taxNumber ? c.taxNumber.trim() : c.name) : '';
    const legalOrg = c.registerNumber ? wrap('ram:SpecifiedLegalOrganization', el('ram:ID', [c.registerCourt, c.registerNumber].filter(Boolean).join(' ')) + el('ram:TradingBusinessName', c.tradeName)) : '';

    out += '<ram:ApplicableHeaderTradeAgreement>' +
      el('ram:BuyerReference', buyerReference(inv, b)) +
      '<ram:SellerTradeParty>' + sellerId + el('ram:Name', c.name) + el('ram:Description', legalInfo(c)) + legalOrg +
      sellerContact + address(c) +
      (c.email ? `<ram:URIUniversalCommunication>${el('ram:URIID', c.email, { schemeID: 'EM' })}</ram:URIUniversalCommunication>` : '') +
      (sellerTax ? `<ram:SpecifiedTaxRegistration>${sellerTax}</ram:SpecifiedTaxRegistration>` : '') +
      (sellerFc ? `<ram:SpecifiedTaxRegistration>${sellerFc}</ram:SpecifiedTaxRegistration>` : '') +
      '</ram:SellerTradeParty>' +
      '<ram:BuyerTradeParty>' + el('ram:ID', b.number) + el('ram:Name', b.name) +
      wrap('ram:DefinedTradeContact', el('ram:PersonName', b.contact)) + address(b) +
      (b.type === 'b2g' && b.leitwegId
        ? `<ram:URIUniversalCommunication>${el('ram:URIID', b.leitwegId.trim(), { schemeID: '0204' })}</ram:URIUniversalCommunication>`
        : (b.email ? `<ram:URIUniversalCommunication>${el('ram:URIID', b.email.trim(), { schemeID: 'EM' })}</ram:URIUniversalCommunication>` : '')) +
      (buyerVat ? `<ram:SpecifiedTaxRegistration>${el('ram:ID', buyerVat, { schemeID: 'VA' })}</ram:SpecifiedTaxRegistration>` : '') +
      '</ram:BuyerTradeParty>' +
      (inv.source && inv.source.type === 'order' && inv.source.number ? `<ram:SellerOrderReferencedDocument>${el('ram:IssuerAssignedID', inv.source.number)}</ram:SellerOrderReferencedDocument>` : '') +
      (inv.orderRef ? `<ram:BuyerOrderReferencedDocument>${el('ram:IssuerAssignedID', inv.orderRef.trim())}</ram:BuyerOrderReferencedDocument>` : '') +
      '</ram:ApplicableHeaderTradeAgreement>\n';

    // Lieferung
    let delivery = '';
    const hasDeliveryDate = inv.serviceMode !== 'period' && inv.serviceDate;
    // Lieferanschrift: Pflicht bei Warenlieferungen ins Ausland; sonst nur, damit das Element nicht leer bleibt
    if (mode.delivery || !hasDeliveryDate) {
      delivery += `<ram:ShipToTradeParty>${el('ram:Name', b.name)}${address(b)}</ram:ShipToTradeParty>`;
    }
    if (hasDeliveryDate) {
      delivery += `<ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime>${date102(inv.serviceDate)}</ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>`;
    }
    out += `<ram:ApplicableHeaderTradeDelivery>${delivery}</ram:ApplicableHeaderTradeDelivery>\n`;

    // Abrechnung
    let pay;
    if (inv.kind === 'cancellation') {
      pay = '<ram:TypeCode>ZZZ</ram:TypeCode><ram:Information>Erstattung bzw. Verrechnung</ram:Information>';
    } else if (inv.paymentMeans === 'cash') {
      pay = '<ram:TypeCode>10</ram:TypeCode><ram:Information>Barzahlung</ram:Information>';
    } else if (inv.paymentMeans === 'other') {
      pay = '<ram:TypeCode>ZZZ</ram:TypeCode>' + el('ram:Information', (inv.paymentNote || 'Sonstige Zahlungsart').trim());
    } else {
      const iban = L.normalizeIban(c.iban);
      const bic = String(c.bic || '').replace(/\s/g, '').toUpperCase();
      pay = '<ram:TypeCode>58</ram:TypeCode><ram:Information>SEPA-Überweisung</ram:Information>' +
        wrap('ram:PayeePartyCreditorFinancialAccount', el('ram:IBANID', iban) + el('ram:AccountName', c.accountHolder || c.name)) +
        (L.isValidBic(bic) ? wrap('ram:PayeeSpecifiedCreditorFinancialInstitution', el('ram:BICID', bic)) : '');
    }

    const taxes = t.breakdown.map((g) => {
      const exempt = !['S', 'Z'].includes(g.cat);
      const code = exempt ? mode.vatex : '';
      return '<ram:ApplicableTradeTax>' + el('ram:CalculatedAmount', amt(g.tax)) + '<ram:TypeCode>VAT</ram:TypeCode>' +
        (exempt ? el('ram:ExemptionReason', reasonText || mode.label) : '') +
        el('ram:BasisAmount', amt(g.base)) + el('ram:CategoryCode', g.cat) +
        (code ? el('ram:ExemptionReasonCode', code) : '') +
        el('ram:RateApplicablePercent', M.toCanonical(g.rate, 2)) + '</ram:ApplicableTradeTax>';
    }).join('');

    const period = inv.serviceMode === 'period' && inv.serviceStart && inv.serviceEnd
      ? `<ram:BillingSpecifiedPeriod><ram:StartDateTime>${date102(inv.serviceStart)}</ram:StartDateTime><ram:EndDateTime>${date102(inv.serviceEnd)}</ram:EndDateTime></ram:BillingSpecifiedPeriod>`
      : '';

    const terms = '<ram:SpecifiedTradePaymentTerms>' + el('ram:Description', paymentTermsText(inv, t)) +
      (inv.kind !== 'cancellation' && t.dueDate ? `<ram:DueDateDateTime>${date102(t.dueDate)}</ram:DueDateDateTime>` : '') +
      '</ram:SpecifiedTradePaymentTerms>';

    const sums = '<ram:SpecifiedTradeSettlementHeaderMonetarySummation>' +
      el('ram:LineTotalAmount', amt(t.net)) + el('ram:TaxBasisTotalAmount', amt(t.net)) +
      el('ram:TaxTotalAmount', amt(t.tax), { currencyID: 'EUR' }) + el('ram:GrandTotalAmount', amt(t.gross)) +
      el('ram:DuePayableAmount', amt(t.due)) + '</ram:SpecifiedTradeSettlementHeaderMonetarySummation>';

    const preceding = inv.kind === 'cancellation' && inv.cancels
      ? `<ram:InvoiceReferencedDocument>${el('ram:IssuerAssignedID', inv.cancels.number)}<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${RA.util.isoTo102(inv.cancels.date)}</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:InvoiceReferencedDocument>`
      : '';

    out += '<ram:ApplicableHeaderTradeSettlement>' + el('ram:PaymentReference', inv.number) +
      '<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>' +
      `<ram:SpecifiedTradeSettlementPaymentMeans>${pay}</ram:SpecifiedTradeSettlementPaymentMeans>` +
      taxes + period + terms + sums + preceding +
      '</ram:ApplicableHeaderTradeSettlement>\n';

    out += '</rsm:SupplyChainTradeTransaction>\n</rsm:CrossIndustryInvoice>\n';
    return out;
  }

  /** Baut das Dokument-Objekt aus einer Rechnung (festgeschrieben: Schnappschüsse; Entwurf: aktuelle Daten). */
  function docFor(inv, settings, customer) {
    const seller = inv.seller || (settings && settings.company) || {};
    const buyer = inv.buyer || customer || {};
    return { inv, seller, buyer, totals: RA.calc.computeInvoice(inv) };
  }

  RA.xml = { buildCII, docFor, escape: x, GUIDELINE, paymentTermsText, buyerReference };
})(globalThis.RA = globalThis.RA || {});
