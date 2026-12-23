'use strict';
/* HTML-Vorschau einer Rechnung (inhaltsgleich mit dem PDF). */
(function (RA) {
  const { html, raw } = RA.util;

  function qrSvg(data) {
    if (!data || !globalThis.qrcode) return '';
    const m = RA.epc.matrix(data);
    const n = m.length;
    let d = '';
    m.forEach((row, r) => row.forEach((dark, c) => { if (dark) d += `M${c} ${r}h1v1h-1z`; }));
    return `<svg class="p-qr-svg" viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="GiroCode"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  function render(doc, opts = {}) {
    const U = RA.util;
    const M = RA.money;
    const L = RA.legal;
    const T = RA.texts;
    const { inv, seller: c, buyer: b, totals: t } = doc;
    const mode = L.TAX_MODES[inv.taxMode] || L.TAX_MODES.standard;
    const draft = !!opts.draft;
    const logo = opts.logo && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(opts.logo) ? opts.logo : '';
    const sender = [c.name, c.street, [c.zip, c.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
    const qrData = !draft && T.isInvoice(inv) && opts.giroCode !== false && inv.kind !== 'cancellation' && inv.paymentMeans === 'transfer' && L.isValidIban(c.iban)
      ? RA.epc.payload({ name: c.accountHolder || c.name, iban: c.iban, bic: c.bic, amountCents: t.gross, text: inv.number ? 'Rechnung ' + inv.number : '' })
      : null;
    const note = L.taxNote(inv);
    const nl = (s) => String(s || '').split('\n').map((line, i) => html`${i ? raw('<br>') : ''}${line}`);

    return html`
<article class="paper${draft ? ' is-draft' : ''} font-${opts.font === 'serif' ? 'serif' : 'sans'} logo-${['left', 'center'].includes(opts.logoPos) ? opts.logoPos : 'right'} logo-size-${['S', 'L'].includes(opts.logoSize) ? opts.logoSize : 'M'}" lang="de" data-accent="${/^#[0-9a-f]{6}$/i.test(opts.accent || '') ? opts.accent : '#1f4e79'}">
  ${draft ? html`<div class="p-watermark" aria-hidden="true">ENTWURF</div>` : ''}
  <header class="p-head">
    <div class="p-brand">${opts.showName !== false ? html`<div class="p-name">${c.name || 'Ihr Firmenname'}</div>` : ''}
      <div class="p-sub">${[c.owner && c.owner !== c.name ? 'Inh. ' + c.owner : '', c.street, [c.zip, c.city].filter(Boolean).join(' '), c.phone ? 'Tel. ' + c.phone : '', c.email].filter(Boolean).join('  ·  ')}</div></div>
    ${logo ? html`<img class="p-logo" src="${logo}" alt="Logo">` : ''}
  </header>
  <div class="p-top">
    <div class="p-address">
      <div class="p-sender">${sender}</div>
      ${T.buyerAddressLines(b).map((l) => html`<div>${l}</div>`)}
    </div>
    <dl class="p-info">${T.infoRows(inv, t, b, draft).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>
  </div>
  <h2 class="p-subject">${T.subject(inv, draft)}</h2>
  ${T.intro(inv) ? html`<p class="p-intro">${nl(T.intro(inv))}</p>` : ''}
  <table class="p-items">
    <thead><tr><th>Pos.</th><th>Beschreibung</th><th class="r">Menge</th><th>Einheit</th><th class="r">Einzelpreis</th>${mode.perLineRate ? html`<th class="r">USt.</th>` : ''}<th class="r">Gesamt</th></tr></thead>
    <tbody>${t.lines.map((l) => html`<tr>
      <td class="muted">${l.index}</td>
      <td>${l.item.name}${l.item.articleNo ? html`<div class="p-details">Art.-Nr. ${l.item.articleNo}</div>` : ''}${l.item.details ? html`<div class="p-details">${nl(l.item.details)}</div>` : ''}</td>
      <td class="r">${M.fmtQty(l.qty)}</td><td>${L.unitLabel(l.item.unit)}</td><td class="r">${M.fmtPrice(l.price)}</td>
      ${mode.perLineRate ? html`<td class="r">${M.fmtPercent(l.rate)} %</td>` : ''}<td class="r">${M.format(l.net, 2)}</td></tr>`)}</tbody>
  </table>
  <table class="p-totals"><tbody>
    ${mode.perLineRate ? html`<tr><td>Summe netto</td><td>${M.fmtMoney(t.net)}</td></tr>
      ${t.breakdown.map((g) => html`<tr><td>zzgl. ${M.fmtPercent(g.rate)} % USt. auf ${M.fmtMoney(g.base)}</td><td>${M.fmtMoney(g.tax)}</td></tr>`)}` : ''}
    ${!mode.perLineRate && inv.taxMode !== 'kleinunternehmer' ? html`<tr><td>Summe netto</td><td>${M.fmtMoney(t.net)}</td></tr><tr><td>Umsatzsteuer</td><td>${M.fmtMoney(0n)}</td></tr>` : ''}
    <tr class="p-grand"><td>${T.totalLabel(inv)}</td><td>${M.fmtMoney(t.gross)}</td></tr>
  </tbody></table>
  ${note ? html`<p class="p-note">${note}</p>` : ''}
  ${T.propertyNote(inv) ? html`<p>${T.propertyNote(inv)}</p>` : ''}
  <div class="p-pay"><p>${T.payment(inv, t, c)}</p>${qrData ? html`<figure class="p-qr">${raw(qrSvg(qrData))}<figcaption>GiroCode – mit Banking-App scannen</figcaption></figure>` : ''}</div>
  ${inv.notes ? html`<p>${nl(inv.notes)}</p>` : ''}
  ${inv.closingText ? html`<p>${nl(inv.closingText)}</p>` : ''}
  ${!draft && opts.einvoice ? html`<p class="p-hint">${T.EINVOICE_HINT}</p>` : ''}
  <footer class="p-foot">${T.footerColumns(c).map((col) => html`<div>${col.map((x) => html`<div>${x}</div>`)}</div>`)}</footer>
</article>`;
  }

  RA.preview = { render, qrSvg };
})(globalThis.RA = globalThis.RA || {});
