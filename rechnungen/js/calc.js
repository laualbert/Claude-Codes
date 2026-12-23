'use strict';
/*
 * Rechnungsberechnung nach EN 16931:
 * Positionsbetrag = Menge × Einzelpreis (auf Cent gerundet),
 * Steuer je Steuersatz = Summe der Positionen × Satz (auf Cent gerundet, BR-CO-17).
 */
(function (RA) {
  function computeInvoice(inv) {
    const M = RA.money;
    const L = RA.legal;
    const U = RA.util;
    const mode = L.TAX_MODES[inv.taxMode] || L.TAX_MODES.standard;
    const lines = (inv.items || []).map((it, idx) => {
      const qty = M.parseCanonical(it.quantity, 4);
      const price = M.parseCanonical(it.price, 4);
      const net = qty !== null && price !== null ? M.rescale(qty * price, 8, 2) : 0n;
      let rate = 0n;
      let cat = mode.cat;
      if (mode.perLineRate) {
        rate = M.parseCanonical(String(it.taxRate === undefined ? '19' : it.taxRate), 2);
        if (rate === null) rate = 1900n;
        cat = rate > 0n ? 'S' : 'Z';
      }
      return { index: idx + 1, item: it, qty: qty === null ? 0n : qty, price: price === null ? 0n : price, net, rate, cat };
    });

    const groups = new Map();
    for (const l of lines) {
      const key = l.cat + '|' + l.rate;
      if (!groups.has(key)) groups.set(key, { cat: l.cat, rate: l.rate, base: 0n, tax: 0n });
      groups.get(key).base += l.net;
    }
    const breakdown = [...groups.values()].sort((a, b) => (a.rate === b.rate ? a.cat.localeCompare(b.cat) : (b.rate > a.rate ? 1 : -1)));
    for (const g of breakdown) g.tax = mode.perLineRate ? M.percentOf(g.base, g.rate) : 0n;

    const net = lines.reduce((s, l) => s + l.net, 0n);
    const tax = breakdown.reduce((s, g) => s + g.tax, 0n);
    const gross = net + tax;

    const validDate = U.isISODate(inv.date);
    const days = /^\d{1,3}$/.test(String(inv.paymentDays)) ? Number(inv.paymentDays) : 14;
    const dueDate = validDate ? U.addDays(inv.date, days) : '';

    let skonto = null;
    const pct = M.parseCanonical(inv.skontoPercent, 2);
    if (pct !== null && pct > 0n && pct < 10000n && /^\d{1,3}$/.test(String(inv.skontoDays || '')) && validDate && gross > 0n) {
      const amount = M.percentOf(gross, pct);
      skonto = { percent: pct, days: Number(inv.skontoDays), date: U.addDays(inv.date, Number(inv.skontoDays)), amount, payable: gross - amount };
    }

    return { lines, breakdown, net, tax, gross, due: gross, dueDate, paymentDays: days, skonto, mode };
  }

  function serviceText(inv) {
    const f = RA.util.fmtDate;
    if (inv.serviceMode === 'period') return { label: 'Leistungszeitraum', value: `${f(inv.serviceStart)} – ${f(inv.serviceEnd)}` };
    return { label: 'Leistungsdatum', value: f(inv.serviceDate) };
  }

  /** Netto-Summe (Cent) einer festgeschriebenen Rechnung, Stornos negativ. */
  function signedNet(inv) {
    const t = inv.totals ? BigInt(inv.totals.net) : computeInvoice(inv).net;
    return inv.kind === 'cancellation' ? -t : t;
  }

  function isFinal(inv) { return inv.status !== 'draft'; }

  /** Status für Listen: Entwurf, offen, überfällig, bezahlt, storniert, Storno. */
  function displayStatus(inv, today) {
    if (inv.status === 'draft') return { key: 'draft', label: 'Entwurf' };
    if (inv.kind === 'cancellation') return { key: 'storno', label: 'Stornorechnung' };
    if (inv.status === 'cancelled') return { key: 'cancelled', label: 'Storniert' };
    if (inv.status === 'paid') return { key: 'paid', label: 'Bezahlt' };
    const due = inv.totals && inv.totals.dueDate;
    if (due && today > due) return { key: 'overdue', label: 'Überfällig' };
    return { key: 'open', label: 'Offen' };
  }

  /** Kennzahlen für die Übersicht. */
  function stats(invoices, today) {
    const year = today.slice(0, 4);
    const prevYear = String(Number(year) - 1);
    const res = { openCount: 0, openSum: 0n, overdueCount: 0, overdueSum: 0n, revenueYear: 0n, revenuePrev: 0n, drafts: 0 };
    for (const inv of invoices) {
      if (inv.status === 'draft') { res.drafts++; continue; }
      const y = String(inv.date || '').slice(0, 4);
      if (y === year) res.revenueYear += signedNet(inv);
      if (y === prevYear) res.revenuePrev += signedNet(inv);
      const st = displayStatus(inv, today).key;
      if (st === 'open' || st === 'overdue') {
        const g = BigInt(inv.totals.gross);
        res.openCount++; res.openSum += g;
        if (st === 'overdue') { res.overdueCount++; res.overdueSum += g; }
      }
    }
    return res;
  }

  RA.calc = { computeInvoice, serviceText, signedNet, isFinal, displayStatus, stats };
})(globalThis.RA = globalThis.RA || {});
