'use strict';
/* Gemeinsame Belegtexte für PDF und HTML-Vorschau (damit beide inhaltlich identisch sind). */
(function (RA) {
  const typeOf = (d) => d.docType || 'invoice';
  const isInvoice = (d) => typeOf(d) === 'invoice';

  function subject(d, draft) {
    const t = typeOf(d);
    if (t === 'offer') return draft ? 'Angebot (Entwurf)' : 'Angebot Nr. ' + d.number;
    if (t === 'order') return draft ? 'Auftragsbestätigung (Entwurf)' : 'Auftragsbestätigung Nr. ' + d.number;
    if (draft) return d.kind === 'cancellation' ? 'Stornorechnung (Entwurf)' : 'Rechnungsentwurf – keine gültige Rechnung';
    return (d.kind === 'cancellation' ? 'Stornorechnung Nr. ' : 'Rechnung Nr. ') + d.number;
  }

  function totalLabel(d) {
    const t = typeOf(d);
    if (t === 'offer') return 'Angebotssumme';
    if (t === 'order') return 'Auftragssumme';
    return d.kind === 'cancellation' ? 'Stornobetrag' : 'Rechnungsbetrag';
  }

  function intro(d) {
    if (d.kind === 'cancellation' && d.cancels) {
      return `Hiermit stornieren wir die Rechnung Nr. ${d.cancels.number} vom ${RA.util.fmtDate(d.cancels.date)} vollständig.`;
    }
    return d.introText || '';
  }

  /** Zahlungsbedingungen für Angebote/Aufträge (Zahlung erfolgt erst nach Rechnung). */
  function conditions(d, t) {
    const U = RA.util;
    let s;
    if (d.paymentMeans === 'cash') s = 'Zahlungsbedingungen: Zahlung in bar bei Abholung bzw. Lieferung.';
    else if (t.paymentDays === 0) s = 'Zahlungsbedingungen: zahlbar sofort nach Rechnungsstellung ohne Abzug.';
    else s = `Zahlungsbedingungen: zahlbar innerhalb von ${t.paymentDays} Tagen nach Rechnungsstellung ohne Abzug.`;
    if (typeOf(d) === 'offer' && U.isISODate(d.validUntil)) s += ` Dieses Angebot ist gültig bis zum ${U.fmtDate(d.validUntil)}.`;
    if (typeOf(d) === 'order' && U.isISODate(d.deadline)) s += ` Voraussichtliche Fertigstellung bis zum ${U.fmtDate(d.deadline)}.`;
    return s;
  }

  /** Zahlungshinweis. Hängt nur von festgeschriebenen Daten ab (nicht vom Bezahlt-Status). */
  function payment(d, t, c) {
    const U = RA.util;
    const M = RA.money;
    if (!isInvoice(d)) return conditions(d, t);
    if (d.kind === 'cancellation') {
      const ref = d.cancels ? ` Nr. ${d.cancels.number} vom ${U.fmtDate(d.cancels.date)}` : '';
      return `Diese Stornorechnung hebt die Rechnung${ref} vollständig auf. Bereits gezahlte Beträge erstatten wir bzw. verrechnen sie mit offenen Forderungen.`;
    }
    const due = U.fmtDate(t.dueDate);
    let s;
    if (d.paymentMeans === 'cash') {
      s = t.paymentDays === 0 ? 'Zahlung in bar, sofort fällig.' : `Zahlung in bar bis zum ${due}.`;
    } else if (d.paymentMeans === 'other') {
      s = `Zahlungsart: ${(d.paymentNote || 'nach Vereinbarung').trim()}. Zahlbar ${t.paymentDays === 0 ? 'sofort' : 'bis zum ' + due} ohne Abzug.`;
    } else {
      s = (t.paymentDays === 0 ? 'Bitte überweisen Sie den Rechnungsbetrag sofort ohne Abzug' : `Bitte überweisen Sie den Rechnungsbetrag bis zum ${due} ohne Abzug`) +
        (c.iban ? ` auf das Konto IBAN ${RA.legal.formatIban(c.iban)}` : '') +
        (d.number ? ` unter Angabe der Rechnungsnummer ${d.number}.` : '.');
    }
    if (t.skonto) {
      s += ` Bei Zahlung bis zum ${U.fmtDate(t.skonto.date)} gewähren wir ${M.fmtPercent(t.skonto.percent)} % Skonto (Zahlbetrag ${M.fmtMoney(t.skonto.payable)}).`;
    }
    return s;
  }

  function buyerAddressLines(b) {
    const L = RA.legal;
    return [
      b.name, b.contact, b.street, b.street2,
      [b.zip, b.city].filter(Boolean).join(' '),
      b.country && b.country !== 'DE' ? L.countryName(b.country).toUpperCase() : '',
    ].filter((x) => x && String(x).trim());
  }

  /** Kopfzeilen rechts (Nummer, Datum, …). */
  function infoRows(d, t, b, draft) {
    const U = RA.util;
    const mode = RA.legal.TAX_MODES[d.taxMode] || {};
    const type = typeOf(d);
    const rows = [];
    const num = draft ? 'wird vergeben' : d.number;
    const hasService = d.serviceMode === 'period' ? U.isISODate(d.serviceStart) : U.isISODate(d.serviceDate);
    if (type === 'offer') {
      rows.push(['Angebotsnr.', num]);
      rows.push(['Datum', U.fmtDate(d.date)]);
      if (U.isISODate(d.validUntil)) rows.push(['Gültig bis', U.fmtDate(d.validUntil)]);
    } else if (type === 'order') {
      rows.push(['Auftragsnr.', num]);
      rows.push(['Datum', U.fmtDate(d.date)]);
      if (U.isISODate(d.deadline)) rows.push(['Fertig bis', U.fmtDate(d.deadline)]);
    } else {
      rows.push([d.kind === 'cancellation' ? 'Storno-Nr.' : 'Rechnungsnr.', num]);
      rows.push([d.kind === 'cancellation' ? 'Datum' : 'Rechnungsdatum', U.fmtDate(d.date)]);
    }
    if (type === 'invoice' || hasService) {
      const svc = RA.calc.serviceText(d);
      rows.push([type === 'invoice' ? svc.label : (d.serviceMode === 'period' ? 'Ausführung' : 'Lieferung am'), svc.value]);
    }
    if (d.kind === 'cancellation' && d.cancels) {
      rows.push(['Zu Rechnung', d.cancels.number]);
      rows.push(['vom', U.fmtDate(d.cancels.date)]);
    }
    if (b.number) rows.push(['Kundennr.', b.number]);
    if (b.vatId && (mode.buyerVatId || (b.country && b.country !== 'DE'))) rows.push(['USt-IdNr. Kunde', RA.legal.normalizeVatId(b.vatId)]);
    if (d.orderRef) rows.push([type === 'offer' ? 'Ihre Anfrage' : 'Ihre Bestellung', d.orderRef]);
    if (d.source && d.source.number && d.source.type === 'order') rows.push(['Auftrag', d.source.number]);
    if (d.source && d.source.number && d.source.type === 'offer') rows.push(['Angebot', d.source.number]);
    if (b.leitwegId && type === 'invoice') rows.push(['Leitweg-ID', b.leitwegId]);
    if (type === 'invoice' && d.kind !== 'cancellation' && t.dueDate) rows.push(['Fällig am', U.fmtDate(t.dueDate)]);
    return rows;
  }

  function footerColumns(c) {
    const L = RA.legal;
    const lf = L.LEGAL_FORMS[c.legalForm];
    return [
      [c.name, c.owner && c.owner !== c.name ? 'Inh. ' + c.owner : '', c.street, [c.zip, c.city].filter(Boolean).join(' '), c.country && c.country !== 'DE' ? L.countryName(c.country) : ''],
      [c.phone ? 'Tel. ' + c.phone : '', c.email, c.web],
      c.iban ? [c.bankName, 'IBAN ' + L.formatIban(c.iban), c.bic ? 'BIC ' + c.bic.toUpperCase() : '', c.accountHolder && c.accountHolder !== c.name ? 'Inhaber: ' + c.accountHolder : ''] : [],
      [
        c.taxNumber ? 'Steuernr. ' + c.taxNumber : '',
        c.vatId ? 'USt-IdNr. ' + L.normalizeVatId(c.vatId) : '',
        (c.registerCourt || c.registerNumber) ? [c.registerCourt, c.registerNumber].filter(Boolean).join(', ') : '',
        c.managingDirectors ? ((lf && lf.label === 'AG') ? 'Vorstand: ' : 'Geschäftsführung: ') + c.managingDirectors : '',
      ],
    ].map((col) => col.filter((x) => x && String(x).trim())).filter((col) => col.length);
  }

  const propertyNote = (d) => (d.propertyRelated && isInvoice(d) ? RA.legal.PROPERTY_NOTE : '');

  const EINVOICE_HINT = 'Diese Rechnung enthält eine E-Rechnung im Format ZUGFeRD / Factur-X (Profil EN 16931). Maßgeblich sind die eingebetteten XML-Daten.';

  RA.texts = { subject, totalLabel, intro, payment, conditions, buyerAddressLines, infoRows, footerColumns, propertyNote, isInvoice, EINVOICE_HINT };
})(globalThis.RA = globalThis.RA || {});
