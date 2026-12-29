'use strict';
/* Ansichten und Aktionen der Oberfläche. */
(function (RA) {
  const U = RA.util;
  const M = RA.money;
  const L = RA.legal;
  const C = RA.calc;
  const X = RA.xml;
  const T = RA.texts;
  const UI = RA.ui;
  const K = RA.core;
  const { html, raw } = U;
  const { state, DOC_TYPES } = K;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const today = () => U.todayISO();
  const nowIso = () => new Date().toISOString();
  const app = () => RA.app;
  const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

  /* ------------------------------------------------------------------ Hilfsfunktionen */
  function fmtDateWd(iso) {
    if (!U.isISODate(iso)) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${U.fmtDate(iso)}`;
  }
  function relDays(iso) {
    const n = U.daysBetween(today(), iso);
    if (n === 0) return 'heute';
    if (n === 1) return 'morgen';
    if (n === -1) return 'seit gestern überfällig';
    if (n < 0) return `seit ${-n} Tagen überfällig`;
    return `in ${n} Tagen`;
  }
  const opt = (value, label, current) => html`<option value="${value}"${String(value) === String(current) ? raw(' selected') : ''}>${label}</option>`;
  const field = (label, inner, extra = '') => html`<label class="field ${extra}"><span>${label}</span>${inner}</label>`;
  const input = (attrs, value) => html`<input ${raw(attrs)} value="${value === undefined || value === null ? '' : value}">`;
  const countryOptions = (current) => L.COUNTRIES.map(([code, name]) => opt(code, name, current || 'DE'));
  const badge = (d) => { const s = K.docStatus(d); return html`<span class="badge ${s.key}">${s.label}</span>`; };
  const typeLabel = (d) => (d.kind === 'cancellation' ? 'Stornorechnung' : DOC_TYPES[K.typeOf(d)].label);

  function docRow(d) {
    const b = d.buyer || K.customerById(d.customerId) || {};
    const gross = d.totals ? BigInt(d.totals.gross) : C.computeInvoice(d).gross;
    const type = K.typeOf(d);
    const extra = type === 'order' && d.deadline ? ' · fertig bis ' + U.fmtDate(d.deadline)
      : type === 'offer' && d.validUntil && d.status !== 'draft' ? ' · gültig bis ' + U.fmtDate(d.validUntil) : '';
    return html`<a class="list-row" href="#/beleg/${d.id}">
      <div class="lr-main"><strong>${d.number || 'Entwurf'}</strong> <span class="muted">${b.name || 'ohne Kunde'}</span></div>
      <div class="lr-meta"><span class="muted">${U.fmtDate(d.date)}${extra}</span> ${badge(d)}</div>
      <div class="lr-amount${d.kind === 'cancellation' ? ' neg' : ''}">${d.kind === 'cancellation' ? '−' : ''}${M.fmtMoney(gross)}</div>
    </a>`;
  }

  function settingsComplete() {
    const c = state.settings.company;
    return !!(c.name && c.street && c.zip && c.city && (c.taxNumber || c.vatId));
  }

  function fitPapers(root = document) {
    for (const wrap of root.querySelectorAll('.paper-wrap')) {
      const paper = wrap.querySelector('.paper');
      if (!paper) continue;
      paper.style.zoom = String(Math.min(1, wrap.clientWidth / 794));
      const accent = /^#[0-9a-f]{6}$/i.test(paper.dataset.accent || '') ? paper.dataset.accent : '#1f4e79';
      paper.style.setProperty('--p-accent', accent);
      paper.style.setProperty('--p-accent-soft', U.mixHex(accent, '#ffffff', 0.88));
    }
    for (const sw of root.querySelectorAll('[data-swatch]')) sw.style.background = sw.dataset.swatch;
  }

  const openOrders = () => K.docsOfType('order').filter((o) => o.status !== 'draft' && o.status !== 'cancelled' && !o.deliveredAt && !o.invoicedAt);
  const byDeadline = (a, b) => (a.deadline || '9999') < (b.deadline || '9999') ? -1 : (a.deadline || '9999') > (b.deadline || '9999') ? 1 : (a.number || '').localeCompare(b.number || '');

  /* ------------------------------------------------------------------ Übersicht */
  function viewDashboard() {
    const invoices = K.docsOfType('invoice');
    const st = C.stats(invoices, today());
    const year = today().slice(0, 4);
    const ku = state.settings.tax.kleinunternehmer;
    const ei = L.eInvoiceStatus(today());
    const lastBackup = state.meta.lastBackup;
    const backupDays = lastBackup ? U.daysBetween(lastBackup.slice(0, 10), today()) : null;
    const finals = state.docs.filter((d) => d.status !== 'draft').length;
    const recent = state.docs.slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 6);
    const prevManual = M.parseInput(state.settings.tax.prevYearRevenue, 2);
    const prev = prevManual !== null && prevManual > st.revenuePrev ? prevManual : st.revenuePrev;
    const iosHint = UI.isIOS() && !UI.isStandalone() && location.protocol.startsWith('http');
    const orders = openOrders().sort(byDeadline);
    const offersOpen = K.docsOfType('offer').filter((o) => K.docStatus(o).key === 'open');
    const offersSum = offersOpen.reduce((s, o) => s + BigInt(o.totals.gross), 0n);

    return html`
    ${!settingsComplete() ? html`<div class="notice warn"><strong>Willkommen!</strong> Bitte tragen Sie zuerst Ihre Firmendaten ein – Name, Anschrift und Steuernummer sind Pflichtangaben auf jeder Rechnung.
      <a class="btn primary small" href="#/einstellungen">Firmendaten eintragen</a></div>` : ''}
    ${iosHint ? html`<div class="notice info"><strong>Tipp fürs iPhone:</strong> Tippen Sie in Safari auf „Teilen“ → „Zum Home-Bildschirm“ und nutzen Sie die App ab dann nur noch über das neue Symbol. Die installierte App hat einen eigenen, dauerhaften Speicher und funktioniert offline. (Bereits hier erfasste Daten übertragen Sie per Datensicherung.)</div>` : ''}
    ${finals > 0 && (backupDays === null || backupDays > 14) ? html`<div class="notice warn"><strong>Datensicherung:</strong> ${backupDays === null ? 'Sie haben noch keine Sicherung erstellt.' : `Letzte Sicherung vor ${backupDays} Tagen.`} Die Daten liegen nur auf diesem Gerät.
      <button type="button" class="btn small" data-action="backup">Jetzt sichern</button></div>` : ''}
    <div class="cards-3">
      <a class="stat" href="#/belege?typ=rechnung&f=open"><span>Offene Rechnungen</span><b>${M.fmtMoney(st.openSum)}</b><small>${st.openCount} Rechnung${st.openCount === 1 ? '' : 'en'}${st.overdueCount ? ` · ${st.overdueCount} überfällig` : ''}</small></a>
      <a class="stat" href="#/belege?typ=angebot&f=open"><span>Offene Angebote</span><b>${M.fmtMoney(offersSum)}</b><small>${offersOpen.length} Angebot${offersOpen.length === 1 ? '' : 'e'}</small></a>
      <a class="stat${orders.some((o) => o.deadline && o.deadline < today()) ? ' alert' : ''}" href="#/produktion"><span>In Produktion</span><b>${orders.length}</b><small>Auftr${orders.length === 1 ? 'ag' : 'äge'}${orders.filter((o) => o.deadline && o.deadline < today()).length ? ' · ' + orders.filter((o) => o.deadline && o.deadline < today()).length + ' überfällig' : ''}</small></a>
      <div class="stat"><span>Umsatz ${year} (netto)</span><b>${M.fmtMoney(st.revenueYear)}</b><small>laut Rechnungen</small></div>
    </div>
    <div class="row gap wrap">
      <a class="btn big" href="#/beleg/neu?typ=angebot">+ Angebot</a>
      <a class="btn big" href="#/beleg/neu?typ=auftrag">+ Auftrag</a>
      <a class="btn primary big" href="#/beleg/neu?typ=rechnung">+ Rechnung</a>
    </div>
    <section class="card">
      <div class="card-head"><h2>Nächste Fertigstellungstermine</h2><a href="#/produktion">Produktion</a></div>
      ${orders.length ? html`<div class="list">${orders.slice(0, 6).map((o) => {
        const p = K.prodProgress(o);
        return html`<a class="list-row" href="#/beleg/${o.id}">
          <div class="lr-main"><strong>${o.number}</strong> <span class="muted">${(o.buyer || {}).name || ''}</span></div>
          <div class="lr-meta"><span class="${o.deadline && o.deadline < today() ? 'text-err' : 'muted'}">${o.deadline ? fmtDateWd(o.deadline) + ' · ' + relDays(o.deadline) : 'ohne Termin'}</span></div>
          <div class="lr-amount muted">${p.done}/${p.total} fertig</div></a>`;
      })}</div>` : html`<p class="muted">Keine offenen Aufträge.</p>`}
    </section>
    ${ku ? html`<section class="card">
      <h2>Grenzen für „ohne Mehrwertsteuer“ (§ 19 UStG)</h2>
      <div class="meter-row"><span>Umsatz ${year}</span><meter min="0" max="10000000" low="8000000" high="9500000" optimum="0" value="${String(st.revenueYear < 0n ? 0n : st.revenueYear)}"></meter><span>${M.fmtMoney(st.revenueYear)} von 100.000 €</span></div>
      <div class="meter-row"><span>Vorjahr ${Number(year) - 1}</span><meter min="0" max="2500000" low="2000000" high="2400000" optimum="0" value="${String(prev < 0n ? 0n : prev)}"></meter><span>${M.fmtMoney(prev)} von 25.000 €</span></div>
      ${st.revenueYear > L.KU_LIMIT_CURR ? html`<p class="notice error">Die Grenze von 100.000 € ist überschritten. Ab dem Umsatz, mit dem die Grenze überschritten wurde, gilt die Regelbesteuerung (Umsatzsteuer ausweisen). Bitte steuerlich beraten lassen.</p>` : ''}
      ${prev > L.KU_LIMIT_PREV ? html`<p class="notice error">Der Vorjahresumsatz liegt über 25.000 € – die Kleinunternehmerregelung ist in diesem Jahr nicht anwendbar.</p>` : ''}
      <p class="muted small">Richtwert aus den Rechnungen dieser App (netto, nach Rechnungsdatum). Maßgeblich ist Ihr Gesamtumsatz laut Buchhaltung. Vorjahresumsatz anpassbar unter Einstellungen.</p>
    </section>` : ''}
    <section class="card">
      <h2>${ei.title}</h2>
      <p>${ei.text}</p>
      ${ku ? html`<p>Als Kleinunternehmer sind Sie von der Pflicht zur <b>Ausstellung</b> von E-Rechnungen ausgenommen (§ 34a UStDV), müssen sie aber <b>empfangen</b> können.</p>` : ''}
      <p class="muted small">Diese App erzeugt PDF-Rechnungen mit eingebetteter E-Rechnung (ZUGFeRD/Factur-X, EN 16931) und auf Wunsch XRechnung. Empfangene E-Rechnungen können Sie unter „E-Rechnung prüfen“ lesbar anzeigen.</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Zuletzt bearbeitet</h2><a href="#/belege?typ=rechnung">Alle Belege</a></div>
      ${recent.length ? html`<div class="list">${recent.map(docRow)}</div>` : html`<p class="muted">Noch keine Belege.</p>`}
    </section>`;
  }

  /* ------------------------------------------------------------------ Belegliste */
  const FILTERS = {
    invoice: [['all', 'Alle'], ['draft', 'Entwürfe'], ['open', 'Offen'], ['overdue', 'Überfällig'], ['paid', 'Bezahlt'], ['cancelled', 'Storniert']],
    offer: [['all', 'Alle'], ['draft', 'Entwürfe'], ['open', 'Offen'], ['accepted', 'Angenommen'], ['closed', 'Abgelehnt/abgelaufen']],
    order: [['all', 'Alle'], ['draft', 'Entwürfe'], ['active', 'In Arbeit'], ['done', 'Geliefert'], ['invoiced', 'Abgerechnet'], ['cancelled', 'Storniert']],
  };

  function matchFilter(d, type, f) {
    if (f === 'all') return true;
    if (f === 'draft') return d.status === 'draft';
    if (d.status === 'draft') return false;
    if (type === 'invoice') {
      const s = C.displayStatus(d, today()).key;
      if (f === 'open') return s === 'open' || s === 'overdue';
      if (f === 'cancelled') return s === 'cancelled' || s === 'storno';
      return s === f;
    }
    if (type === 'offer') {
      const s = K.docStatus(d).key;
      if (f === 'open') return s === 'open';
      if (f === 'accepted') return d.status === 'accepted';
      if (f === 'closed') return d.status === 'rejected' || d.status === 'cancelled' || s === 'overdue';
      return false;
    }
    if (f === 'cancelled') return d.status === 'cancelled';
    if (d.status === 'cancelled') return false;
    if (f === 'invoiced') return !!d.invoicedAt;
    if (f === 'done') return !!d.deliveredAt && !d.invoicedAt;
    if (f === 'active') return !d.deliveredAt && !d.invoicedAt;
    return false;
  }

  function viewDocs(params) {
    const tt = K.typeBySlug(params.get('typ')) || DOC_TYPES.invoice;
    const type = tt.key;
    const f = params.get('f') || 'all';
    const q = (params.get('q') || '').toLowerCase();
    let list = K.docsOfType(type).filter((d) => matchFilter(d, type, f));
    if (q) {
      list = list.filter((d) => {
        const b = d.buyer || K.customerById(d.customerId) || {};
        return [d.number, b.name, b.number, d.orderRef, ...(d.items || []).map((i) => i.name)].join(' ').toLowerCase().includes(q);
      });
    }
    list.sort((a, b) => {
      if (a.status === 'draft' && b.status !== 'draft') return -1;
      if (b.status === 'draft' && a.status !== 'draft') return 1;
      if (type === 'order' && f !== 'all') return byDeadline(a, b);
      return (b.date + (b.number || '')).localeCompare(a.date + (a.number || ''));
    });
    const base = `#/belege?typ=${tt.slug}`;
    return html`
    <div class="segmented-nav" role="tablist">${Object.values(DOC_TYPES).map((t) => html`<a role="tab" class="${t.key === type ? 'active' : ''}" href="#/belege?typ=${t.slug}">${t.plural}</a>`)}</div>
    <div class="row gap wrap">
      <a class="btn primary" href="#/beleg/neu?typ=${tt.slug}">+ ${tt.create}</a>
      <input type="search" class="grow" id="doc-search" data-base="${base}" placeholder="Suchen: Nummer, Kunde, Leistung …" value="${params.get('q') || ''}" aria-label="Belege durchsuchen">
    </div>
    <div class="chips" role="tablist">${FILTERS[type].map(([k, label]) => html`<a role="tab" class="chip${f === k ? ' active' : ''}" href="${base}&f=${k}${q ? '&q=' + encodeURIComponent(q) : ''}">${label}</a>`)}</div>
    ${list.length ? html`<div class="list card">${list.map(docRow)}</div>` : html`<p class="muted center">Keine ${tt.plural} gefunden.</p>`}`;
  }

  /* ------------------------------------------------------------------ Editor (Entwurf) */
  function itemRow(it, i, line, mode) {
    const qty = M.parseCanonical(it.quantity, 4);
    const price = M.parseCanonical(it.price, 4);
    return html`<div class="item" data-index="${i}">
      <div class="item-pos" aria-hidden="true">${i + 1}</div>
      ${field('Leistung / Artikel', html`<input data-item="${i}" data-key="name" value="${it.name}" list="item-suggestions" placeholder="z. B. Gravur" maxlength="200">`, 'item-name')}
      ${field('Menge', html`<input data-item="${i}" data-key="quantity" inputmode="decimal" value="${qty === null ? it.quantity : M.fmtQty(qty)}">`, 'item-qty')}
      ${field('Einheit', html`<select data-item="${i}" data-key="unit">${L.UNITS.map(([c, l]) => opt(c, l, it.unit))}</select>`, 'item-unit')}
      ${field('Preis netto (€)', html`<input data-item="${i}" data-key="price" inputmode="decimal" value="${price === null ? it.price : M.fmtPrice(price)}" placeholder="0,00">`, 'item-price')}
      ${mode.perLineRate ? field('USt.', html`<select data-item="${i}" data-key="taxRate">${L.STANDARD_RATES.map((r) => opt(r, r + ' %', it.taxRate))}</select>`, 'item-rate') : ''}
      <div class="field item-total"><span>Gesamt netto</span><output id="line-${i}">${M.fmtMoney(line ? line.net : 0n)}</output></div>
      ${field('Beschreibung (optional)', html`<textarea data-item="${i}" data-key="details" rows="1" maxlength="1000">${it.details}</textarea>`, 'item-details')}
      <div class="item-tools">
        ${it.articleNo ? html`<span class="muted small art-no">Art.-Nr. ${it.articleNo}</span>` : html`<button type="button" class="icon-btn" data-action="item-save-article" data-index="${i}" aria-label="Als Artikel speichern" title="Im Artikelstamm speichern">☆</button>`}
        <button type="button" class="icon-btn" data-action="item-up" data-index="${i}" aria-label="Position nach oben" title="Nach oben">↑</button>
        <button type="button" class="icon-btn" data-action="item-down" data-index="${i}" aria-label="Position nach unten" title="Nach unten">↓</button>
        <button type="button" class="icon-btn danger" data-action="item-remove" data-index="${i}" aria-label="Position löschen" title="Löschen">✕</button>
      </div>
    </div>`;
  }

  function totalsBlock(d, t) {
    const mode = t.mode;
    return html`<dl class="totals">
      ${mode.perLineRate || d.taxMode !== 'kleinunternehmer' ? html`<dt>Summe netto</dt><dd>${M.fmtMoney(t.net)}</dd>` : ''}
      ${mode.perLineRate ? t.breakdown.map((g) => html`<dt>zzgl. ${M.fmtPercent(g.rate)} % USt. auf ${M.fmtMoney(g.base)}</dt><dd>${M.fmtMoney(g.tax)}</dd>`) : ''}
      <dt class="grand">${T.totalLabel(d)}</dt><dd class="grand">${M.fmtMoney(t.gross)}</dd>
      ${t.skonto && K.typeOf(d) === 'invoice' ? html`<dt>Mit ${M.fmtPercent(t.skonto.percent)} % Skonto bis ${U.fmtDate(t.skonto.date)}</dt><dd>${M.fmtMoney(t.skonto.payable)}</dd>` : ''}
    </dl>`;
  }

  function checksBlock(d, v) {
    const isInv = K.typeOf(d) === 'invoice';
    const title = isInv ? 'Prüfung der Pflichtangaben' : 'Prüfung';
    if (!v.errors.length && !v.warnings.length) {
      return html`<h2>${title}</h2><p class="ok-line">✓ ${isInv ? 'Alle Pflichtangaben nach § 14 UStG sind vorhanden.' : 'Alle nötigen Angaben sind vorhanden.'}</p>
        ${v.infos.map((m) => html`<p class="notice info small">${m.msg}</p>`)}`;
    }
    return html`<h2>${title}</h2>
      ${v.errors.length ? html`<ul class="issues error">${v.errors.map((m) => html`<li>${m.msg}</li>`)}</ul>` : ''}
      ${v.warnings.length ? html`<ul class="issues warn">${v.warnings.map((m) => html`<li>${m.msg}</li>`)}</ul>` : ''}
      ${v.infos.map((m) => html`<p class="notice info small">${m.msg}</p>`)}`;
  }

  function itemSuggestions() {
    const names = new Set(state.articles.map((a) => a.name));
    for (const d of state.docs) for (const it of d.items || []) if (it.name) names.add(it.name);
    return Array.from(names).slice(0, 300);
  }

  function viewEditor(d) {
    const type = K.typeOf(d);
    const tt = DOC_TYPES[type];
    const isInv = type === 'invoice';
    const cust = K.customerById(d.customerId);
    const t = C.computeInvoice(d);
    const mode = t.mode;
    const v = K.validationFor(d);
    const customers = state.customers.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const moreOpen = !!(d.orderRef || d.buyerReference || d.notes || d.skontoPercent || d.internalNote);
    const dateLabel = { offer: 'Angebotsdatum', order: 'Auftragsdatum', invoice: 'Rechnungsdatum' }[type];
    return html`
    <form class="editor" id="editor" autocomplete="off" novalidate>
      ${d.kind === 'cancellation' ? html`<div class="notice info">Stornorechnung zu ${d.cancels ? d.cancels.number : ''}</div>` : ''}
      ${d.source && d.source.number ? html`<div class="notice info small">Erstellt aus ${DOC_TYPES[d.source.type].label} ${d.source.number}.</div>` : ''}
      <section class="card">
        <h2>Kunde</h2>
        <div class="row gap end">
          ${field('Kunde', html`<select data-field="customerId" data-rerender>
            ${opt('', customers.length ? '– Kunde wählen –' : '– noch keine Kunden –', d.customerId)}
            ${customers.map((c) => opt(c.id, (c.number ? c.number + ' · ' : '') + c.name + (c.city ? ' · ' + c.city : ''), d.customerId))}
          </select>`, 'grow')}
          <button type="button" class="btn" data-action="customer-quick">+ Neuer Kunde</button>
        </div>
        ${cust ? html`<p class="muted small addr">${T.buyerAddressLines(cust).join(', ')}${cust.vatId ? ' · USt-IdNr. ' + cust.vatId : ''}${cust.email ? ' · ' + cust.email : ''}
          · <a href="#/kunde/${cust.id}">bearbeiten</a></p>` : ''}
      </section>
      <section class="card">
        <h2>Datum &amp; Bedingungen</h2>
        <div class="grid">
          ${field(dateLabel, html`<input type="date" data-field="date" value="${d.date}" required>`)}
          ${type === 'offer' ? field('Gültig bis (Bindefrist)', html`<input type="date" data-field="validUntil" value="${d.validUntil}">`) : ''}
          ${type === 'order' ? field('Fertig bis (Termin)', html`<input type="date" data-field="deadline" value="${d.deadline}">`) : ''}
          ${isInv ? html`
            ${field('Leistung', html`<select data-field="serviceMode" data-rerender>${opt('date', 'an einem Tag', d.serviceMode)}${opt('period', 'im Zeitraum', d.serviceMode)}</select>`)}
            ${d.serviceMode === 'period'
              ? html`${field('Leistung von', html`<input type="date" data-field="serviceStart" value="${d.serviceStart}">`)}${field('bis', html`<input type="date" data-field="serviceEnd" value="${d.serviceEnd}">`)}`
              : field('Liefer-/Leistungsdatum', html`<input type="date" data-field="serviceDate" value="${d.serviceDate}">`)}`
            : field('Liefer-/Ausführungsdatum (optional)', html`<input type="date" data-field="serviceDate" value="${d.serviceDate}">`)}
        </div>
        <div class="grid">
          ${field('Zahlungsart', html`<select data-field="paymentMeans" data-rerender>${Object.entries(L.PAYMENT_MEANS).map(([k, p]) => opt(k, p.label, d.paymentMeans))}</select>`)}
          ${d.paymentMeans === 'other' ? field('Zahlungsart (Text)', html`<input data-field="paymentNote" value="${d.paymentNote}" placeholder="z. B. PayPal an mail@beispiel.de" maxlength="120">`) : ''}
          ${field(isInv ? 'Zahlungsziel (Tage)' : 'Zahlungsziel nach Rechnung (Tage)', html`<input data-field="paymentDays" inputmode="numeric" value="${d.paymentDays}" maxlength="3">`)}
          ${isInv ? html`<div class="field"><span>Fällig am</span><output id="due-out">${U.fmtDate(t.dueDate)}</output></div>` : ''}
        </div>
      </section>
      <section class="card">
        <h2>Umsatzsteuer</h2>
        ${field('Steuerfall', html`<select data-field="taxMode" data-rerender>${Object.entries(L.TAX_MODES).map(([k, m]) => opt(k, m.label, d.taxMode))}</select>`)}
        <p class="muted small">${mode.help}</p>
        ${mode.customReason ? field('Befreiungsvorschrift (erscheint auf dem Beleg)', html`<input data-field="exemptReason" value="${d.exemptReason}" placeholder="z. B. Steuerfrei gemäß § 4 Nr. 14 Buchst. a UStG" maxlength="200">`) : ''}
        ${mode.note ? html`<p class="hint">Pflichthinweis: „${mode.note}“</p>` : ''}
        ${isInv && cust && cust.type === 'b2c' ? html`<label class="check"><input type="checkbox" data-field="propertyRelated"${d.propertyRelated ? raw(' checked') : ''}> Bau- oder Handwerkerleistung am Grundstück/Gebäude eines Privatkunden – Pflichthinweis zur 2-jährigen Aufbewahrung drucken (§ 14 Abs. 4 Nr. 9 UStG)</label>` : ''}
      </section>
      <section class="card">
        <h2>Positionen</h2>
        <div class="items${mode.perLineRate ? ' with-rate' : ''}" id="items">${d.items.map((it, i) => itemRow(it, i, t.lines[i], mode))}</div>
        <div class="row gap wrap">
          <button type="button" class="btn" data-action="item-add">+ Position</button>
          <button type="button" class="btn" data-action="item-from-article">+ Aus Artikelstamm</button>
        </div>
        <datalist id="item-suggestions">${itemSuggestions().map((n) => html`<option value="${n}"></option>`)}</datalist>
      </section>
      <section class="card">
        <details${moreOpen ? raw(' open') : ''}><summary>Texte, Bezüge${isInv ? ', Skonto' : ''}, interne Notiz</summary>
          <div class="grid">
            ${field(type === 'offer' ? 'Ihre Anfrage / Zeichen' : 'Bestellnummer / Ihr Zeichen', html`<input data-field="orderRef" value="${d.orderRef}" maxlength="80">`)}
            ${isInv ? field('Käuferreferenz / Leitweg-ID', html`<input data-field="buyerReference" value="${d.buyerReference}" placeholder="${cust && cust.leitwegId ? cust.leitwegId : 'optional'}" maxlength="80">`) : ''}
            ${isInv ? field('Skonto (%)', html`<input data-field="skontoPercent" inputmode="decimal" value="${d.skontoPercent ? M.format(M.parseCanonical(d.skontoPercent, 2) || 0n, 2, 0, 2) : ''}" placeholder="z. B. 2">`) : ''}
            ${isInv ? field('Skonto-Frist (Tage)', html`<input data-field="skontoDays" inputmode="numeric" value="${d.skontoDays}" placeholder="z. B. 10" maxlength="3">`) : ''}
          </div>
          ${field('Einleitungstext', html`<textarea data-field="introText" rows="3" maxlength="2000">${d.introText}</textarea>`)}
          ${field('Hinweise (optional, wird gedruckt)', html`<textarea data-field="notes" rows="2" maxlength="2000">${d.notes}</textarea>`)}
          ${field('Schlusstext', html`<textarea data-field="closingText" rows="2" maxlength="1000">${d.closingText}</textarea>`)}
          ${field('Interne Notiz (wird nicht gedruckt, z. B. für die Produktion)', html`<textarea data-field="internalNote" rows="2" maxlength="1000">${d.internalNote || ''}</textarea>`)}
        </details>
      </section>
      <section class="card totals-card" id="totals">${totalsBlock(d, t)}</section>
      <section class="card" id="checks">${checksBlock(d, v)}</section>
      <div class="actions sticky">
        <span class="muted small" id="save-state">Entwurf wird automatisch gespeichert</span>
        <button type="button" class="btn danger ghost" data-action="draft-delete">Löschen</button>
        <button type="button" class="btn" data-action="draft-preview">Vorschau</button>
        <button type="button" class="btn primary" data-action="draft-finalize">${isInv ? html`Festschreiben<span class="wide-only">&nbsp;&amp; erstellen</span>` : tt.finalize}</button>
      </div>
    </form>`;
  }

  function scheduleSave() {
    const el = $('#save-state');
    if (el) el.textContent = 'Wird gespeichert …';
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(flushSave, 500);
  }

  async function flushSave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = null;
    const d = state.edit;
    if (!d || d.status !== 'draft') return;
    d.updatedAt = nowIso();
    if (!K.docById(d.id)) state.docs.push(d);
    try {
      await K.saveDoc(d);
      const el = $('#save-state');
      if (el) el.textContent = 'Entwurf gespeichert ✓';
    } catch (e) { UI.toast('Speichern fehlgeschlagen: ' + e.message, 'error'); }
  }

  function updateEditorLive() {
    const d = state.edit;
    const t = C.computeInvoice(d);
    t.lines.forEach((l, i) => { const o = $('#line-' + i); if (o) o.textContent = M.fmtMoney(l.net); });
    const tot = $('#totals');
    if (tot) tot.innerHTML = String(totalsBlock(d, t));
    const chk = $('#checks');
    if (chk) chk.innerHTML = String(checksBlock(d, K.validationFor(d)));
    const due = $('#due-out');
    if (due) due.textContent = U.fmtDate(t.dueDate);
  }

  function onEditorInput(el) {
    const d = state.edit;
    if (!d) return;
    if (el.dataset.field) {
      const f = el.dataset.field;
      if (f === 'skontoPercent') {
        const v = M.parseInput(el.value, 2);
        el.classList.toggle('invalid', el.value.trim() !== '' && v === null);
        d.skontoPercent = v === null ? '' : M.toCanonical(v, 2);
      } else if (el.type === 'checkbox') {
        d[f] = el.checked;
      } else {
        d[f] = el.value;
      }
      if (f === 'date' && d.serviceMode === 'date' && K.typeOf(d) === 'invoice' && el.dataset.prev === d.serviceDate) {
        d.serviceDate = el.value;
        const sd = $('[data-field="serviceDate"]');
        if (sd) sd.value = el.value;
      }
      el.dataset.prev = el.value;
    } else if (el.dataset.item !== undefined) {
      const it = d.items[Number(el.dataset.item)];
      if (!it) return;
      const key = el.dataset.key;
      if (key === 'quantity' || key === 'price') {
        const v = M.parseInput(el.value, 4);
        el.classList.toggle('invalid', el.value.trim() !== '' && v === null);
        it[key] = v === null ? '' : M.toCanonical(v, 4);
      } else {
        it[key] = el.value;
        if (key === 'name' && it.articleId) {
          const a = K.articleById(it.articleId);
          if (!a || a.name !== el.value) { it.articleId = ''; it.articleNo = ''; }
        }
      }
    }
    scheduleSave();
    updateEditorLive();
  }

  /** Bekannte Leistung gewählt: Daten aus dem Artikelstamm bzw. vom letzten Mal übernehmen. */
  function onItemNameChange(el) {
    const d = state.edit;
    const it = d && d.items[Number(el.dataset.item)];
    if (!it || !it.name) return false;
    const a = state.articles.find((x) => x.name === it.name);
    if (a) {
      Object.assign(it, { articleId: a.id, articleNo: a.number || '', unit: a.unit || it.unit, taxRate: String(a.taxRate || it.taxRate) });
      if (!it.price) it.price = a.price || '';
      if (!it.details) it.details = a.details || '';
      return true;
    }
    if (!it.price) {
      const prev = state.docs.flatMap((x) => x.items || []).filter((x) => x !== it && x.name === it.name && x.price).pop();
      if (prev) { Object.assign(it, { price: prev.price, unit: prev.unit, taxRate: prev.taxRate, details: it.details || prev.details }); return true; }
    }
    return false;
  }

  function applyCustomerDefaults(d, c) {
    if (!c) return;
    if (c.country && c.country !== 'DE' && d.taxMode === 'standard' && !state.settings.tax.kleinunternehmer && c.type !== 'b2c') {
      d.taxMode = L.isEU(c.country) ? 'eu_service' : 'non_taxable';
      UI.toast(`Steuerfall auf „${L.TAX_MODES[d.taxMode].label}“ gesetzt – bitte prüfen.`);
    }
  }

  async function articlePicker() {
    if (!state.articles.length) { UI.toast('Noch keine Artikel – legen Sie sie unter „Artikel & Leistungen“ an oder speichern Sie Positionen mit ☆.'); return null; }
    const list = state.articles.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return UI.modal({
      title: 'Aus Artikelstamm einfügen', wide: true,
      body: html`<input type="search" id="art-search" placeholder="Suchen: Name, Nummer …" aria-label="Artikel suchen">
        <div class="list art-pick" id="art-list">${list.map((a) => html`<button type="button" class="list-row art-row" data-id="${a.id}" data-q="${[a.number, a.name, a.details].join(' ').toLowerCase()}">
          <div class="lr-main"><strong>${a.name}</strong> <span class="muted">${a.number || ''} · ${L.ARTICLE_TYPES[a.type] || ''}</span></div>
          <div class="lr-meta muted small">${a.details || ''}</div>
          <div class="lr-amount">${a.price ? M.fmtPrice(M.parseCanonical(a.price, 4)) + ' €' : '–'} / ${L.unitLabel(a.unit)}</div></button>`)}</div>`,
      actions: [{ label: 'Schließen', value: null }],
      onOpen: (w, close) => {
        const inp = $('#art-search', w);
        inp.addEventListener('input', () => { const q = inp.value.toLowerCase(); for (const r of $$('.art-row', w)) r.hidden = !r.dataset.q.includes(q); });
        $('#art-list', w).addEventListener('click', (e) => { const r = e.target.closest('.art-row'); if (r) close(r.dataset.id); });
      },
    });
  }

  async function editorAction(action, btn) {
    const d = state.edit;
    const i = Number(btn.dataset.index);
    if (action === 'item-add') {
      d.items.push(K.newItem());
      app().rerenderKeepScroll();
      const inputs = $$('[data-key="name"]');
      if (inputs.length) inputs[inputs.length - 1].focus();
    } else if (action === 'item-from-article') {
      const id = await articlePicker();
      const a = id && K.articleById(id);
      if (!a) return;
      const blank = d.items.length === 1 && !d.items[0].name && !d.items[0].price;
      if (blank) d.items = [];
      d.items.push(K.itemFromArticle(a));
      app().rerenderKeepScroll();
    } else if (action === 'item-save-article') {
      const it = d.items[i];
      if (!it || !String(it.name || '').trim()) { UI.toast('Bitte zuerst eine Bezeichnung eingeben.', 'warn'); return; }
      const existing = state.articles.find((a) => a.name.trim().toLowerCase() === it.name.trim().toLowerCase());
      if (existing) { Object.assign(it, { articleId: existing.id, articleNo: existing.number }); UI.toast(`Bereits im Stamm als ${existing.number}.`); app().rerenderKeepScroll(); scheduleSave(); return; }
      const a = { id: U.uid(), number: await K.nextStammNumber('article'), type: 'service', name: it.name.trim(), details: it.details || '', unit: it.unit, price: it.price, taxRate: it.taxRate || '19', notes: '', createdAt: nowIso(), updatedAt: nowIso() };
      state.articles.push(a);
      await K.saveArticle(a);
      Object.assign(it, { articleId: a.id, articleNo: a.number });
      UI.toast(`Als Artikel ${a.number} gespeichert.`, 'success');
      app().rerenderKeepScroll();
    } else if (action === 'item-remove') {
      if (d.items.length === 1) d.items = [K.newItem()]; else d.items.splice(i, 1);
      app().rerenderKeepScroll();
    } else if (action === 'item-up' && i > 0) {
      [d.items[i - 1], d.items[i]] = [d.items[i], d.items[i - 1]];
      app().rerenderKeepScroll();
    } else if (action === 'item-down' && i < d.items.length - 1) {
      [d.items[i + 1], d.items[i]] = [d.items[i], d.items[i + 1]];
      app().rerenderKeepScroll();
    } else if (action === 'customer-quick') {
      const c = await customerDialog();
      if (c) { d.customerId = c.id; applyCustomerDefaults(d, c); app().rerenderKeepScroll(); }
    } else if (action === 'draft-preview') {
      await flushSave();
      showPreview(d, true);
    } else if (action === 'draft-delete') {
      if (await UI.confirm('Entwurf löschen?', 'Entwürfe sind noch keine Belege und dürfen gelöscht werden.', 'Löschen', true)) {
        clearTimeout(state.saveTimer);
        state.docs = state.docs.filter((x) => x.id !== d.id);
        await state.db.delete('docs', d.id);
        state.edit = null;
        location.hash = '#/belege?typ=' + DOC_TYPES[K.typeOf(d)].slug;
      }
      return;
    } else if (action === 'draft-finalize') {
      await finalizeFlow(d);
      return;
    }
    scheduleSave();
  }

  async function finalizeFlow(d) {
    await flushSave();
    const type = K.typeOf(d);
    const v = K.validationFor(d);
    if (v.errors.length) {
      UI.toast('Bitte zuerst die rot markierten Angaben ergänzen.', 'error');
      const chk = $('#checks');
      if (chk) chk.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const preview = K.nextNumberPreview(type, d.date);
    const tt = DOC_TYPES[type];
    const ok = await UI.confirm(type === 'invoice' ? 'Rechnung festschreiben?' : `${tt.label} erstellen?`, html`
      <p>Der Beleg erhält die Nummer <b>${preview}</b> und wird danach <b>unveränderbar</b> gespeichert${type === 'invoice' ? ' (GoBD). Korrekturen sind nur noch über eine Stornorechnung möglich.' : '. Für Änderungen legen Sie eine neue Version an („Kopieren“).'}</p>
      ${v.warnings.length ? html`<p>Bitte beachten:</p><ul class="issues warn">${v.warnings.map((w) => html`<li>${w.msg}</li>`)}</ul>` : ''}`, type === 'invoice' ? 'Festschreiben' : tt.finalize);
    if (!ok) return;
    try {
      await UI.busy('Beleg wird erstellt …', () => K.finalize(d));
      state.edit = null;
      UI.toast(`${tt.label} ${d.number} erstellt.`, 'success');
      app().go('#/beleg/' + d.id);
    } catch (e) {
      UI.toast('Fehler beim Festschreiben: ' + e.message, 'error');
    }
  }

  /* ------------------------------------------------------------------ Vorschau, PDF, E-Mail */
  async function showPreview(d, draft) {
    const lay = K.layoutFor(d);
    const v = await UI.modal({
      title: draft ? 'Vorschau (Entwurf)' : typeLabel(d),
      wide: true,
      body: html`<div class="paper-wrap">${RA.preview.render(K.docFor(d), Object.assign({}, lay, { draft, einvoice: !draft && K.typeOf(d) === 'invoice' }))}</div>`,
      actions: [{ label: 'Als PDF ansehen', value: 'pdf' }, { label: 'Schließen', value: null, kind: 'primary' }],
      onOpen: (w) => fitPapers(w),
    });
    if (v === 'pdf') return draft ? previewDraftPdf(d) : exportPdf(d);
    return null;
  }

  async function previewDraftPdf(d) {
    try {
      const bytes = await UI.busy('Vorschau wird erstellt …', () => K.buildPdf(d, true));
      UI.fileSheet({ bytes, name: 'Entwurf.pdf', mime: 'application/pdf', title: 'Entwurf (PDF)', text: 'Nur zur Ansicht – ein Entwurf ist kein gültiger Beleg.' });
    } catch (e) { UI.toast(e.message, 'error'); }
  }

  async function exportPdf(d) {
    const bytes = await UI.busy('PDF wird erstellt …', () => K.buildPdf(d, false));
    const isInv = K.typeOf(d) === 'invoice';
    await K.log('export', d, `PDF von ${d.number} erstellt${isInv ? ' (ZUGFeRD, EN 16931)' : ''}`);
    UI.fileSheet({
      bytes, name: K.pdfName(d), mime: 'application/pdf', title: isInv ? 'PDF mit E-Rechnung bereit' : 'PDF bereit',
      text: isInv ? 'Das PDF ist eine E-Rechnung (ZUGFeRD/Factur-X, Profil EN 16931). Bitte unverändert versenden und zusätzlich selbst archivieren (8 Jahre).' : 'Angebote und Auftragsbestätigungen sind Geschäftsbriefe – bitte 6 Jahre aufbewahren.',
    });
  }

  function mailtoUrl(to, subject, body) {
    const addr = String(to || '').replace(/[^A-Za-z0-9.!#$%&'*+/=?^_`{|}~@-]/g, '');
    return `mailto:${addr}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async function mailDialog(d) {
    let bytes;
    try { bytes = await UI.busy('PDF wird erstellt …', () => K.buildPdf(d, false)); } catch (e) { UI.toast(e.message, 'error'); return; }
    const name = K.pdfName(d);
    const m = K.mailTexts(d);
    const file = new File([bytes], name, { type: 'application/pdf' });
    let canShare = false;
    try { canShare = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { canShare = false; }
    const read = (w) => ({ to: $('#mail-to', w).value.trim(), subject: $('#mail-subject', w).value, body: $('#mail-body', w).value });
    let used = null;
    const res = await UI.modal({
      title: `${typeLabel(d)} per E-Mail senden`, wide: true,
      body: html`${field('An', html`<input id="mail-to" type="email" value="${m.to}" placeholder="kunde@beispiel.de">`)}
        ${field('Betreff', html`<input id="mail-subject" value="${m.subject}">`)}
        ${field('Text', html`<textarea id="mail-body" rows="7">${m.body}</textarea>`)}
        <p class="muted small">Die App öffnet Ihr Mail-Programm (z. B. Apple Mail) – direktes Versenden ohne eigenen Server ist technisch nicht möglich. So bleiben Ihre Daten auf dem Gerät.</p>
        ${canShare ? html`<p class="muted small"><b>Mail-App mit PDF:</b> Im nächsten Fenster „Mail“ wählen. PDF und Text sind eingefügt, die Empfängeradresse liegt in der Zwischenablage.</p>` : ''}
        <p class="muted small"><b>E-Mail-Programm + PDF speichern:</b> Öffnet eine fertige E-Mail an den Kunden und speichert das PDF, das Sie dann anhängen.</p>`,
      actions: [
        { label: 'Abbrechen', value: null },
        {
          label: 'E-Mail-Programm + PDF speichern', kind: canShare ? '' : 'primary',
          value: (w) => {
            const v = read(w);
            used = v;
            UI.download(bytes, name, 'application/pdf');
            setTimeout(() => { window.location.href = mailtoUrl(v.to, v.subject, v.body); }, 600);
            return 'mailto';
          },
        },
        ...(canShare ? [{
          label: 'Mail-App mit PDF öffnen', kind: 'primary',
          value: (w) => {
            const v = read(w);
            used = v;
            try { if (v.to && navigator.clipboard) navigator.clipboard.writeText(v.to).catch(() => {}); } catch (e) { /* optional */ }
            navigator.share({ files: [file], title: v.subject, text: v.body }).catch((e) => { if (e && e.name !== 'AbortError') UI.download(bytes, name, 'application/pdf'); });
            return 'share';
          },
        }] : []),
      ],
    });
    if (!res) return;
    d.sentAt = d.sentAt || today();
    d.updatedAt = nowIso();
    await K.saveDoc(d);
    await K.log('sent', d, `${typeLabel(d)} ${d.number} per E-Mail vorbereitet${used && used.to ? ' an ' + used.to : ''}`);
    app().render();
  }

  async function exportXRechnung(d) {
    const doc = K.docFor(d);
    const seller = Object.assign({}, doc.seller);
    for (const k of ['phone', 'email', 'contactName']) if (!seller[k]) seller[k] = state.settings.company[k];
    const buyer = Object.assign({}, doc.buyer);
    const current = K.customerById(d.customerId);
    if (current) for (const k of ['email', 'leitwegId']) if (!buyer[k] && current[k]) buyer[k] = current[k];
    const errs = L.validateForXRechnung(d, { settings: { company: seller }, customer: buyer });
    if (errs.length) {
      await UI.modal({
        title: 'XRechnung nicht möglich',
        body: html`<p>Für eine XRechnung fehlen noch Angaben:</p><ul>${errs.map((e) => html`<li>${e.msg}</li>`)}</ul>
          <p class="muted">Kontaktdaten können Sie in den Einstellungen bzw. beim Kunden ergänzen. Das ZUGFeRD-PDF ist davon nicht betroffen.</p>`,
      });
      return;
    }
    const xml = X.buildCII(Object.assign({}, doc, { seller, buyer }), 'xrechnung');
    await K.log('export', d, `XRechnung (XML) von ${d.number} erstellt`);
    UI.fileSheet({
      bytes: U.utf8(xml), name: `XRechnung_${U.safeFileName(d.number)}.xml`, mime: 'application/xml', title: 'XRechnung bereit',
      text: 'XRechnung 3.0 (CII) – z. B. für Behörden über deren Rechnungseingangsportal. Senden Sie dem Kunden nur ein Format (PDF oder XRechnung), nicht beides als zwei Rechnungen.',
    });
  }

  /* ------------------------------------------------------------------ Etiketten */
  async function labelsDialog(order, onlyItemId) {
    await UI.loadPdfLibs();
    const s = state.settings.labels;
    const F = RA.labels.FORMATS;
    const res = await UI.modal({
      title: `Etiketten für ${order.number}`, wide: true,
      body: html`${field('Etikettenformat', html`<select id="lab-format">${Object.entries(F).map(([k, f]) => opt(k, f.label, s.format))}</select>`)}
        ${field('Erstes Etikett auf dem Bogen (bei angebrochenen Bögen)', html`<input id="lab-start" inputmode="numeric" value="1" maxlength="2">`)}
        <fieldset class="lab-items"><legend>Positionen</legend>${order.items.map((it, i) => html`<label class="check"><input type="checkbox" class="lab-item" value="${it.id}"${!onlyItemId || onlyItemId === it.id ? raw(' checked') : ''}> Pos. ${i + 1}: ${M.fmtQty(M.parseCanonical(it.quantity, 4) || 0n)} ${L.unitLabel(it.unit)} ${it.name}</label>`)}</fieldset>
        <label class="check"><input type="checkbox" id="lab-piece"${s.perPiece ? raw(' checked') : ''}> Ein Etikett je Stück (statt je Position)</label>
        <label class="check"><input type="checkbox" id="lab-qr"${s.qr !== false ? raw(' checked') : ''}> QR-Code mit Auftrags- und Positionsnummer</label>
        <label class="check"><input type="checkbox" id="lab-frame"> Rahmen drucken (Probedruck auf normalem Papier)</label>`,
      actions: [{ label: 'Abbrechen', value: null }, {
        label: 'Etiketten erstellen', kind: 'primary',
        value: (w) => ({
          format: $('#lab-format', w).value, start: Number($('#lab-start', w).value) || 1, ids: $$('.lab-item', w).filter((x) => x.checked).map((x) => x.value),
          perPiece: $('#lab-piece', w).checked, qr: $('#lab-qr', w).checked, frame: $('#lab-frame', w).checked,
        }),
      }],
    });
    if (!res) return;
    if (!res.ids.length) { UI.toast('Bitte mindestens eine Position wählen.', 'warn'); return; }
    state.settings.labels = { format: res.format, qr: res.qr, perPiece: res.perPiece };
    await K.saveSettings();
    const entries = RA.labels.entriesFor(order, res.ids, res.perPiece);
    const bytes = await UI.busy('Etiketten werden erstellt …', () => RA.labels.build(entries, res));
    UI.fileSheet({ bytes, name: `Etiketten_${U.safeFileName(order.number)}.pdf`, mime: 'application/pdf', title: `${entries.length} Etikett${entries.length === 1 ? '' : 'en'} bereit`, text: 'Zum Drucken öffnen bzw. teilen und „Drucken“ wählen. Druckeinstellung: tatsächliche Größe / 100 %.' });
  }

  /* ------------------------------------------------------------------ Produktion */
  const PROD_STATES = { open: '○ offen', wip: '▸ in Arbeit', done: '✓ fertig' };
  const NEXT_STATE = { open: 'wip', wip: 'done', done: 'open' };

  function prodItems(order) {
    const prod = order.production || {};
    return html`<ul class="prod-items">${order.items.map((it, i) => {
      const st = prod[it.id] || 'open';
      return html`<li class="prod-item ${st}">
        <button type="button" class="prod-state ${st}" data-action="prod-cycle" data-id="${order.id}" data-item="${it.id}" aria-label="Status von Position ${i + 1}: ${PROD_STATES[st]} – ändern">${PROD_STATES[st]}</button>
        <span class="prod-text"><b>${M.fmtQty(M.parseCanonical(it.quantity, 4) || 0n)} ${L.unitLabel(it.unit)}</b> ${it.name}${it.details ? html`<small class="muted"> – ${it.details}</small>` : ''}</span>
        <button type="button" class="icon-btn" data-action="prod-label-item" data-id="${order.id}" data-item="${it.id}" aria-label="Etikett für Position ${i + 1}" title="Etikett">🏷</button>
      </li>`;
    })}</ul>`;
  }

  function prodCard(o) {
    const p = K.prodProgress(o);
    const overdue = o.deadline && o.deadline < today();
    return html`<article class="card prod-card${overdue ? ' overdue' : ''}">
      <div class="prod-head">
        <div><a href="#/beleg/${o.id}"><strong>${o.number}</strong></a> · ${(o.buyer || {}).name || ''}
          <div class="small ${overdue ? 'text-err' : 'muted'}">${o.deadline ? 'fertig bis ' + fmtDateWd(o.deadline) + ' · ' + relDays(o.deadline) : 'ohne Termin'}${o.orderRef ? ' · Bestellung ' + o.orderRef : ''}</div></div>
        <span class="badge ${p.done === p.total ? 'paid' : p.done || p.wip ? 'open' : 'draft'}">${p.done}/${p.total} fertig</span>
      </div>
      ${o.internalNote ? html`<p class="prod-note">${o.internalNote}</p>` : ''}
      ${prodItems(o)}
      <div class="row gap wrap prod-actions">
        <button type="button" class="btn small" data-action="prod-labels" data-id="${o.id}">Etiketten</button>
        <button type="button" class="btn small" data-action="prod-deliver" data-id="${o.id}">Geliefert / abgeholt</button>
      </div>
    </article>`;
  }

  function viewProduction(params) {
    const f = params.get('f') || 'open';
    const all = K.docsOfType('order').filter((o) => o.status !== 'draft' && o.status !== 'cancelled');
    const list = all.filter((o) => (f === 'all' ? true : f === 'done' ? !!(o.deliveredAt || o.invoicedAt) : !(o.deliveredAt || o.invoicedAt))).sort(byDeadline);
    const t = today();
    const in7 = U.addDays(t, 7);
    const groups = [
      ['Überfällig', list.filter((o) => o.deadline && o.deadline < t)],
      ['Heute', list.filter((o) => o.deadline === t)],
      ['Nächste 7 Tage', list.filter((o) => o.deadline && o.deadline > t && o.deadline <= in7)],
      ['Später', list.filter((o) => o.deadline && o.deadline > in7)],
      ['Ohne Termin', list.filter((o) => !o.deadline)],
    ].filter(([, l]) => l.length);
    return html`
    <div class="row gap wrap">
      <a class="btn primary" href="#/beleg/neu?typ=auftrag">+ Neuer Auftrag</a>
      <div class="chips">${[['open', 'Offen'], ['done', 'Erledigt'], ['all', 'Alle']].map(([k, l]) => html`<a class="chip${f === k ? ' active' : ''}" href="#/produktion?f=${k}">${l}</a>`)}</div>
    </div>
    ${!list.length ? html`<div class="card"><p class="muted">Keine Aufträge${f === 'open' ? ' in Arbeit' : ''}. Aufträge entstehen aus Auftragsbestätigungen – z. B. per „In Auftrag umwandeln“ aus einem Angebot.</p></div>` : ''}
    ${f === 'done' ? html`<div class="list card">${list.map(docRow)}</div>` : groups.map(([title, l]) => html`<h2 class="group-title">${title} <span class="muted">(${l.length})</span></h2>${l.map(prodCard)}`)}`;
  }

  async function prodAction(action, btn) {
    const o = K.docById(btn.dataset.id);
    if (!o) return;
    if (action === 'prod-cycle') {
      o.production = o.production || {};
      const cur = o.production[btn.dataset.item] || 'open';
      o.production[btn.dataset.item] = NEXT_STATE[cur];
      o.updatedAt = nowIso();
      await K.saveDoc(o);
      const p = K.prodProgress(o);
      if (p.done === p.total && cur === 'wip') UI.toast(`${o.number}: alle Positionen fertig.`, 'success');
      app().rerenderKeepScroll();
    } else if (action === 'prod-labels') {
      await labelsDialog(o);
    } else if (action === 'prod-label-item') {
      await labelsDialog(o, btn.dataset.item);
    } else if (action === 'prod-deliver') {
      await deliverFlow(o);
    }
  }

  async function deliverFlow(o) {
    const res = await UI.modal({
      title: `${o.number} geliefert / abgeholt`,
      body: html`${field('Datum der Lieferung bzw. Abholung', html`<input type="date" id="deliv-date" value="${today()}">`)}
        <label class="check"><input type="checkbox" id="deliv-done" checked> Alle Positionen als fertig markieren</label>
        <p class="muted small">Das Datum wird beim Umwandeln in eine Rechnung als Liefer-/Leistungsdatum vorgeschlagen.</p>`,
      actions: [{ label: 'Abbrechen', value: null }, { label: 'Speichern', kind: 'primary', value: (w) => ({ date: $('#deliv-date', w).value, done: $('#deliv-done', w).checked }) }],
    });
    if (!res || !U.isISODate(res.date)) return;
    o.deliveredAt = res.date;
    if (res.done) { o.production = o.production || {}; for (const it of o.items) o.production[it.id] = 'done'; }
    o.updatedAt = nowIso();
    await K.saveDoc(o);
    await K.log('delivered', o, `Auftrag ${o.number} am ${U.fmtDate(res.date)} geliefert/abgeholt`);
    const make = await UI.confirm('Rechnung erstellen?', `Möchten Sie jetzt die Rechnung zu ${o.number} erstellen?`, 'Rechnung erstellen');
    if (make) return convert(o, 'invoice');
    app().rerenderKeepScroll();
    return null;
  }

  /* ------------------------------------------------------------------ Detailansicht */
  function viewDetail(d) {
    const type = K.typeOf(d);
    const b = d.buyer || {};
    const entries = state.log.filter((l) => l.invoiceId === d.id);
    const lay = K.layoutFor(d);
    const isStorno = d.kind === 'cancellation';
    const cancelled = d.status === 'cancelled';
    const meta = [b.name, U.fmtDate(d.date)];
    if (type === 'offer' && d.validUntil) meta.push('gültig bis ' + U.fmtDate(d.validUntil));
    if (type === 'order' && d.deadline) meta.push('fertig bis ' + fmtDateWd(d.deadline) + (d.deliveredAt ? '' : ' (' + relDays(d.deadline) + ')'));
    if (type === 'invoice' && d.totals.dueDate) meta.push('fällig ' + U.fmtDate(d.totals.dueDate));
    const links = (d.derived || []).map((x) => html` <a href="#/beleg/${x.id}">${DOC_TYPES[x.type].label} ${x.number}</a>`);
    const btnI = (action, label, kind = '') => html`<button type="button" class="btn ${kind}" data-action="${action}">${label}</button>`;
    let actions;
    if (type === 'offer') {
      actions = html`${btnI('doc-pdf', 'PDF', 'primary')}${btnI('doc-mail', 'Per E-Mail senden')}${btnI('doc-view', 'Ansehen')}
        ${!cancelled ? html`${btnI('convert-order', 'In Auftrag umwandeln')}${btnI('convert-invoice', 'In Rechnung umwandeln')}` : ''}
        ${d.status === 'final' ? html`${btnI('offer-accept', 'Angenommen')}${btnI('offer-reject', 'Abgelehnt')}` : btnI('offer-reopen', 'Status zurücksetzen')}
        ${btnI('doc-copy', 'Neue Version (Kopie)')}`;
    } else if (type === 'order') {
      actions = html`${btnI('doc-pdf', 'PDF', 'primary')}${btnI('doc-mail', 'Per E-Mail senden')}${btnI('doc-view', 'Ansehen')}
        ${!cancelled ? html`${btnI('convert-invoice', 'In Rechnung umwandeln')}${btnI('order-labels', 'Etiketten drucken')}
          ${d.deliveredAt ? btnI('order-undeliver', 'Lieferung zurücksetzen') : btnI('order-deliver', 'Geliefert / abgeholt')}` : ''}
        ${btnI('doc-copy', 'Kopieren')}${!cancelled && !d.invoicedAt ? btnI('order-cancel', 'Stornieren', 'danger') : ''}`;
    } else {
      actions = html`${btnI('doc-pdf', 'PDF mit E-Rechnung', 'primary')}${btnI('doc-mail', 'Per E-Mail senden')}${btnI('inv-xrechnung', 'XRechnung (XML)')}${btnI('doc-view', 'Ansehen')}
        ${!isStorno && !cancelled ? (d.status === 'paid' ? btnI('inv-unpaid', 'Zahlung zurücksetzen') : btnI('inv-paid', 'Als bezahlt markieren')) : ''}
        ${btnI('doc-copy', 'Als Vorlage kopieren')}${!isStorno && !cancelled ? btnI('inv-cancel', 'Stornieren', 'danger') : ''}`;
    }
    return html`
    <section class="card detail-head">
      <div class="dh-main">
        <h2>${T.subject(d, false)}</h2>
        <div>${badge(d)}${d.sentAt ? html` <span class="badge neutral">versendet ${U.fmtDate(d.sentAt)}</span>` : ''}</div>
        <p class="muted">${meta.filter(Boolean).join(' · ')}</p>
        ${d.paidAt && d.status === 'paid' ? html`<p class="ok-line">Bezahlt am ${U.fmtDate(d.paidAt)}</p>` : ''}
        ${d.deliveredAt ? html`<p class="ok-line">Geliefert/abgeholt am ${U.fmtDate(d.deliveredAt)}</p>` : ''}
        ${cancelled && d.cancelledBy ? html`<p class="muted">Storniert durch <a href="#/beleg/${d.cancelledBy.id}">${d.cancelledBy.number}</a></p>` : ''}
        ${isStorno && d.cancels ? html`<p class="muted">Storniert <a href="#/beleg/${d.cancels.id}">${d.cancels.number}</a></p>` : ''}
        ${d.source && d.source.id ? html`<p class="muted">Aus <a href="#/beleg/${d.source.id}">${DOC_TYPES[d.source.type].label} ${d.source.number}</a></p>` : ''}
        ${links.length ? html`<p class="muted">Weiter zu:${links}</p>` : ''}
      </div>
      <div class="dh-amount">${isStorno ? '−' : ''}${M.fmtMoney(d.totals.gross)}</div>
    </section>
    <section class="card">
      <div class="action-grid">${actions}</div>
      <p class="muted small">${type === 'invoice' ? html`Festgeschriebene Rechnungen sind unveränderbar. Fehler korrigieren Sie per <b>Stornieren</b> und einer neuen Rechnung (z. B. über „Als Vorlage kopieren“).` : 'Erstellte Belege sind unveränderbar. Für Änderungen legen Sie eine Kopie an.'}</p>
    </section>
    ${type === 'order' && !cancelled ? html`<section class="card">
      <div class="card-head"><h2>Produktion</h2><a href="#/produktion">Zur Übersicht</a></div>
      ${prodItems(d)}
      ${field('Interne Notiz (wird nicht gedruckt)', html`<textarea id="internal-note" rows="2" maxlength="1000">${d.internalNote || ''}</textarea>`)}
      <button type="button" class="btn small" data-action="note-save">Notiz speichern</button>
    </section>` : ''}
    <section class="card"><div class="paper-wrap">${RA.preview.render(K.docFor(d), Object.assign({}, lay, { draft: false, einvoice: type === 'invoice' }))}</div></section>
    <section class="card">
      <h2>Nachweis${type === 'invoice' ? ' (GoBD)' : ''}</h2>
      <p class="small">Erstellt am ${U.fmtDateTime(d.finalizedAt)}. Prüfsumme (SHA-256):<br><code class="hash">${d.hash}</code></p>
      <button type="button" class="btn small" data-action="doc-verify">Unveränderbarkeit prüfen</button>
      <h3>Protokoll</h3>
      <ul class="log">${entries.map((e) => html`<li><time>${U.fmtDateTime(e.ts)}</time> ${e.text}</li>`)}</ul>
    </section>`;
  }

  async function convert(src, type) {
    if (src.status === 'draft') { UI.toast('Bitte den Beleg zuerst erstellen.', 'warn'); return; }
    const d = K.deriveDraft(src, type, false);
    state.docs.push(d);
    await K.saveDoc(d);
    UI.toast(`${DOC_TYPES[type].label} als Entwurf angelegt – bitte prüfen und erstellen.`);
    app().go('#/beleg/' + d.id);
  }

  async function detailAction(action, d) {
    const type = K.typeOf(d);
    if (action === 'doc-pdf') return exportPdf(d).catch((e) => UI.toast(e.message, 'error'));
    if (action === 'doc-mail') return mailDialog(d);
    if (action === 'inv-xrechnung') return exportXRechnung(d);
    if (action === 'doc-view') return showPreview(d, false);
    if (action === 'doc-verify') {
      const ok = await K.verifyIntegrity(d);
      UI.modal({ title: 'Prüfung der Unveränderbarkeit', body: ok ? html`<p class="ok-line">✓ Der Inhalt entspricht exakt dem Stand bei der Erstellung.</p>` : html`<p class="notice error">Achtung: Die gespeicherten Daten weichen von der Prüfsumme ab.</p>` });
      return null;
    }
    if (action === 'doc-copy') {
      const copy = K.deriveDraft(d, type, true);
      if (d.kind === 'cancellation') { copy.kind = 'invoice'; delete copy.cancels; }
      state.docs.push(copy);
      await K.saveDoc(copy);
      UI.toast('Kopie als neuer Entwurf angelegt.');
      app().go('#/beleg/' + copy.id);
      return null;
    }
    if (action === 'convert-order') return convert(d, 'order');
    if (action === 'convert-invoice') return convert(d, 'invoice');
    const setStatus = async (patch, text) => { Object.assign(d, patch, { updatedAt: nowIso() }); await K.saveDoc(d); await K.log('status', d, text); app().render(); };
    if (action === 'offer-accept') return setStatus({ status: 'accepted', acceptedAt: today() }, `Angebot ${d.number} als angenommen markiert`);
    if (action === 'offer-reject') return setStatus({ status: 'rejected', rejectedAt: today() }, `Angebot ${d.number} als abgelehnt markiert`);
    if (action === 'offer-reopen') return setStatus({ status: 'final', acceptedAt: null, rejectedAt: null }, `Angebot ${d.number}: Status zurückgesetzt`);
    if (action === 'order-deliver') return deliverFlow(d);
    if (action === 'order-undeliver') return setStatus({ deliveredAt: null }, `Auftrag ${d.number}: Lieferung zurückgesetzt`);
    if (action === 'order-labels') return labelsDialog(d);
    if (action === 'order-cancel') {
      if (!(await UI.confirm('Auftrag stornieren?', `Der Auftrag ${d.number} wird als storniert markiert und verschwindet aus der Produktion. Der Beleg bleibt erhalten.`, 'Stornieren', true))) return null;
      return setStatus({ status: 'cancelled' }, `Auftrag ${d.number} storniert`);
    }
    if (action === 'note-save') {
      const el = $('#internal-note');
      return setStatus({ internalNote: el ? el.value : '' }, `Interne Notiz zu ${d.number} geändert`);
    }
    if (action === 'inv-paid') {
      const res = await UI.modal({
        title: 'Zahlungseingang erfassen',
        body: html`<label class="field"><span>Bezahlt am</span><input type="date" id="paid-date" value="${today()}"></label>`,
        actions: [{ label: 'Abbrechen', value: null }, { label: 'Speichern', kind: 'primary', value: (w) => $('#paid-date', w).value }],
      });
      if (!res || !U.isISODate(res)) return null;
      return setStatus({ status: 'paid', paidAt: res }, `Zahlungseingang am ${U.fmtDate(res)} erfasst`);
    }
    if (action === 'inv-unpaid') return setStatus({ status: 'final', paidAt: null }, 'Zahlungseingang zurückgesetzt');
    if (action === 'inv-cancel') return cancelInvoiceFlow(d);
    return null;
  }

  async function cancelInvoiceFlow(orig) {
    const ok = await UI.confirm('Rechnung stornieren?', html`<p>Für <b>${orig.number}</b> wird eine <b>Stornorechnung</b> mit eigener Nummer erstellt und festgeschrieben. Die Originalrechnung bleibt erhalten und wird als „storniert“ markiert.</p>
      <p class="muted">Danach können Sie bei Bedarf eine korrigierte neue Rechnung erstellen („Als Vorlage kopieren“).</p>`, 'Stornorechnung erstellen', true);
    if (!ok) return;
    const st = K.newDraft('invoice', {
      kind: 'cancellation', customerId: orig.customerId, date: today(),
      serviceMode: orig.serviceMode, serviceDate: orig.serviceDate, serviceStart: orig.serviceStart, serviceEnd: orig.serviceEnd,
      taxMode: orig.taxMode, exemptReason: orig.exemptReason, propertyRelated: !!orig.propertyRelated, items: K.clone(orig.items),
      introText: '', closingText: orig.closingText, notes: '', orderRef: orig.orderRef, buyerReference: orig.buyerReference,
      paymentMeans: orig.paymentMeans, paymentNote: orig.paymentNote, paymentDays: '0', skontoPercent: '', skontoDays: '',
      cancels: { id: orig.id, number: orig.number, date: orig.date }, source: orig.source || null,
    });
    st.source = null;
    try {
      await UI.busy('Stornorechnung wird erstellt …', async () => {
        state.docs.push(st);
        await K.finalize(st, orig.buyer);
        orig.status = 'cancelled';
        orig.cancelledBy = { id: st.id, number: st.number };
        orig.updatedAt = nowIso();
        await K.saveDoc(orig);
        await K.log('cancel', orig, `Rechnung ${orig.number} storniert durch ${st.number}`);
      });
      UI.toast(`Stornorechnung ${st.number} erstellt.`, 'success');
      app().go('#/beleg/' + st.id);
    } catch (e) { UI.toast('Storno fehlgeschlagen: ' + e.message, 'error'); }
  }

  /* ------------------------------------------------------------------ Kunden */
  function viewCustomers(params) {
    const q = (params.get('q') || '').toLowerCase();
    const list = state.customers.filter((c) => !q || [c.name, c.city, c.number, c.email, c.contact].join(' ').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const count = (id) => state.docs.filter((d) => d.customerId === id && d.status !== 'draft').length;
    return html`
    <div class="row gap wrap">
      <a class="btn primary" href="#/kunde/neu">+ Neuer Kunde</a>
      <input type="search" class="grow" id="cust-search" data-base="#/kunden" placeholder="Kunden suchen: Name, Kundennummer, Ort …" value="${params.get('q') || ''}" aria-label="Kunden durchsuchen">
    </div>
    ${list.length ? html`<div class="list card">${list.map((c) => html`<a class="list-row" href="#/kunde/${c.id}">
      <div class="lr-main"><span class="num-tag">${c.number || '–'}</span> <strong>${c.name}</strong> <span class="muted">${[c.zip, c.city].filter(Boolean).join(' ')}${c.country && c.country !== 'DE' ? ' · ' + L.countryName(c.country) : ''}</span></div>
      <div class="lr-meta"><span class="badge neutral">${c.type === 'b2c' ? 'Privat' : c.type === 'b2g' ? 'Behörde' : 'Unternehmen'}</span> <span class="muted">${c.email || ''}</span></div>
      <div class="lr-amount muted">${count(c.id)} Belege</div></a>`)}</div>`
      : html`<p class="muted center">Noch keine Kunden. Legen Sie Ihren ersten Kunden an.</p>`}`;
  }

  function customerForm(c) {
    return html`<form class="customer-form" id="customer-form" autocomplete="off" novalidate>
      <div class="segmented" role="radiogroup" aria-label="Kundentyp">
        ${[['b2b', 'Unternehmen'], ['b2c', 'Privatperson'], ['b2g', 'Behörde / öffentl. Auftraggeber']].map(([k, l]) => html`<label><input type="radio" name="type" value="${k}"${(c.type || 'b2b') === k ? raw(' checked') : ''}> ${l}</label>`)}
      </div>
      <div class="grid">
        ${field('Name / Firma *', input('name="name" required maxlength="140"', c.name), 'span-2')}
        ${field('Kundennummer', input('name="number" maxlength="30" placeholder="wird automatisch vergeben"', c.number))}
        ${field('Ansprechpartner / Abteilung', input('name="contact" maxlength="100"', c.contact))}
        ${field('Straße und Hausnummer *', input('name="street" maxlength="100"', c.street), 'span-2')}
        ${field('Adresszusatz', input('name="street2" maxlength="100"', c.street2))}
        ${field('PLZ *', input('name="zip" maxlength="12"', c.zip))}
        ${field('Ort *', input('name="city" maxlength="80"', c.city))}
        ${field('Land', html`<select name="country">${countryOptions(c.country)}</select>`)}
        ${field('E-Mail (für Angebote, Rechnungen)', input('name="email" type="email" maxlength="120"', c.email))}
        ${field('Telefon', input('name="phone" maxlength="40"', c.phone))}
        ${field('USt-IdNr. (bei EU-Unternehmen für Reverse Charge)', input('name="vatId" maxlength="20" placeholder="z. B. ATU12345678"', c.vatId))}
        ${field('Leitweg-ID (Behörden, XRechnung)', input('name="leitwegId" maxlength="50" placeholder="z. B. 04011000-12345-12"', c.leitwegId))}
      </div>
      ${field('Notizen (intern)', html`<textarea name="notes" rows="2" maxlength="1000">${c.notes || ''}</textarea>`)}
    </form>`;
  }

  function readCustomerForm(form, c) {
    const fd = new FormData(form);
    const g = (k) => String(fd.get(k) || '').trim();
    return Object.assign(c, {
      type: g('type') || 'b2b', name: g('name'), contact: g('contact'), number: g('number'), street: g('street'), street2: g('street2'),
      zip: g('zip'), city: g('city'), country: g('country') || 'DE', email: g('email'), phone: g('phone'),
      vatId: L.normalizeVatId(g('vatId')), leitwegId: g('leitwegId'), notes: g('notes'),
    });
  }

  function customerIssues(c) {
    const issues = [];
    if (!c.name) issues.push('Name bzw. Firma fehlt.');
    if (!c.street || !c.zip || !c.city) issues.push('Die vollständige Anschrift ist auf Rechnungen Pflicht (außer Kleinbeträge bis 250 €).');
    if (c.email && !L.isValidEmail(c.email)) issues.push('Die E-Mail-Adresse ist ungültig.');
    if (c.vatId && !L.isValidVatId(c.vatId)) issues.push('Die USt-IdNr. hat ein ungewöhnliches Format.');
    if (c.type === 'b2b' && c.country !== 'DE' && L.isEU(c.country) && !c.vatId) issues.push('Für Reverse Charge bei EU-Unternehmen wird die USt-IdNr. benötigt.');
    return issues;
  }

  async function persistCustomer(c, isNew) {
    if (!c.number) c.number = await K.nextStammNumber('customer');
    c.updatedAt = nowIso();
    if (isNew) { c.createdAt = c.updatedAt; state.customers.push(c); }
    await K.saveCustomer(c);
  }

  const numberTaken = (list, c) => !!c.number && list.some((x) => x.id !== c.id && String(x.number).toLowerCase() === String(c.number).toLowerCase());

  async function customerDialog() {
    const c = { id: U.uid(), type: 'b2b', country: 'DE' };
    const res = await UI.modal({
      title: 'Neuer Kunde', wide: true, body: customerForm(c),
      actions: [{ label: 'Abbrechen', value: null }, {
        label: 'Kunde speichern', kind: 'primary',
        validate: (w) => {
          const tmp = readCustomerForm($('#customer-form', w), { id: c.id });
          if (!tmp.name) { UI.toast('Bitte einen Namen eingeben.', 'error'); return false; }
          if (numberTaken(state.customers, tmp)) { UI.toast('Diese Kundennummer ist bereits vergeben.', 'error'); return false; }
          return true;
        },
        value: (w) => readCustomerForm($('#customer-form', w), c),
      }],
    });
    if (!res) return null;
    await persistCustomer(res, true);
    const issues = customerIssues(res);
    if (issues.length) UI.toast(issues[0], 'warn');
    return res;
  }

  function viewCustomerEditor(c, isNew) {
    const docs = isNew ? [] : state.docs.filter((d) => d.customerId === c.id).sort((a, b) => (b.date + (b.number || '')).localeCompare(a.date + (a.number || '')));
    return html`<section class="card">${customerForm(c)}</section>
      <div class="actions">
        ${!isNew ? html`<button type="button" class="btn danger ghost" data-action="customer-delete">Löschen</button>` : ''}
        <button type="button" class="btn primary" data-action="customer-save">Speichern</button>
      </div>
      ${!isNew ? html`<section class="card">
        <div class="card-head"><h2>Belege von ${c.name}</h2></div>
        <div class="row gap wrap">
          <a class="btn small" href="#/beleg/neu?typ=angebot&kunde=${c.id}">+ Angebot</a>
          <a class="btn small" href="#/beleg/neu?typ=auftrag&kunde=${c.id}">+ Auftrag</a>
          <a class="btn small primary" href="#/beleg/neu?typ=rechnung&kunde=${c.id}">+ Rechnung</a>
        </div>
        ${docs.length ? html`<div class="list">${docs.map(docRow)}</div>` : html`<p class="muted">Noch keine Belege.</p>`}
        <p class="muted small">Änderungen an den Kundendaten wirken sich nicht auf bereits erstellte Belege aus – diese enthalten die Daten zum Zeitpunkt der Erstellung.</p>
      </section>` : ''}`;
  }

  async function customerAction(action, c, isNew) {
    if (action === 'customer-save') {
      readCustomerForm($('#customer-form'), c);
      if (!c.name) { UI.toast('Bitte einen Namen eingeben.', 'error'); return; }
      if (numberTaken(state.customers, c)) { UI.toast(`Die Kundennummer ${c.number} ist bereits vergeben.`, 'error'); return; }
      await persistCustomer(c, isNew);
      state.pendingCustomer = null;
      const issues = customerIssues(c);
      UI.toast(issues.length ? 'Gespeichert. Hinweis: ' + issues[0] : `Kunde ${c.number} gespeichert.`, issues.length ? 'warn' : 'success');
      location.hash = '#/kunden';
    } else if (action === 'customer-delete') {
      const used = state.docs.filter((d) => d.customerId === c.id && d.status !== 'draft').length;
      const ok = await UI.confirm('Kunde löschen?', used
        ? `Für diesen Kunden gibt es ${used} erstellte Beleg(e). Diese bleiben mit den damaligen Kundendaten erhalten (Aufbewahrungspflicht).`
        : 'Der Kunde wird von diesem Gerät gelöscht.', 'Löschen', true);
      if (!ok) return;
      state.customers = state.customers.filter((x) => x.id !== c.id);
      await state.db.delete('customers', c.id);
      for (const d of state.docs) if (d.status === 'draft' && d.customerId === c.id) { d.customerId = ''; await K.saveDoc(d); }
      UI.toast('Kunde gelöscht.');
      location.hash = '#/kunden';
    }
  }

  /* ------------------------------------------------------------------ Artikel & Leistungen */
  function viewArticles(params) {
    const q = (params.get('q') || '').toLowerCase();
    const f = params.get('f') || 'all';
    const list = state.articles.filter((a) => (f === 'all' || a.type === f) && (!q || [a.number, a.name, a.details].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return html`
    <div class="row gap wrap">
      <a class="btn primary" href="#/artikel/neu">+ Neuer Artikel</a>
      <input type="search" class="grow" id="art-filter" data-base="#/artikel${f !== 'all' ? '?f=' + f : ''}" placeholder="Suchen: Name, Artikelnummer …" value="${params.get('q') || ''}" aria-label="Artikel durchsuchen">
    </div>
    <div class="chips">${[['all', 'Alle'], ...Object.entries(L.ARTICLE_TYPES)].map(([k, l]) => html`<a class="chip${f === k ? ' active' : ''}" href="#/artikel?f=${k}">${l}</a>`)}</div>
    ${list.length ? html`<div class="list card">${list.map((a) => html`<a class="list-row" href="#/artikel/${a.id}">
      <div class="lr-main"><span class="num-tag">${a.number || '–'}</span> <strong>${a.name}</strong></div>
      <div class="lr-meta"><span class="badge neutral">${L.ARTICLE_TYPES[a.type] || 'Artikel'}</span> <span class="muted">${a.details || ''}</span></div>
      <div class="lr-amount">${a.price ? M.fmtPrice(M.parseCanonical(a.price, 4)) + ' €' : '–'} <span class="muted small">/ ${L.unitLabel(a.unit)}</span></div></a>`)}</div>`
      : html`<p class="muted center">Noch keine Artikel. Legen Sie Materialien und Dienstleistungen an – z. B. „Gravur auf bereitgestelltem Material“ – und fügen Sie sie mit einem Tipp in Angebote und Rechnungen ein.</p>`}`;
  }

  function viewArticleEditor(a, isNew) {
    const price = M.parseCanonical(a.price, 4);
    return html`<section class="card"><form id="article-form" autocomplete="off" novalidate>
      <div class="segmented" role="radiogroup" aria-label="Art">
        ${Object.entries(L.ARTICLE_TYPES).map(([k, l]) => html`<label><input type="radio" name="type" value="${k}"${(a.type || 'service') === k ? raw(' checked') : ''}> ${l}</label>`)}
      </div>
      <div class="grid">
        ${field('Bezeichnung *', input('name="name" required maxlength="200" placeholder="z. B. Gravur auf bereitgestelltem Material"', a.name), 'span-2')}
        ${field('Artikelnummer', input('name="number" maxlength="30" placeholder="wird automatisch vergeben"', a.number))}
        ${field('Einheit', html`<select name="unit">${L.UNITS.map(([k, l]) => opt(k, l, a.unit || 'H87'))}</select>`)}
        ${field('Preis netto (€)', input('name="price" inputmode="decimal" placeholder="0,00"', price === null ? '' : M.fmtPrice(price)))}
        ${field('USt.-Satz', html`<select name="taxRate">${L.STANDARD_RATES.map((r) => opt(r, r + ' %', a.taxRate || '19'))}</select>`)}
      </div>
      ${field('Beschreibung (erscheint auf dem Beleg)', html`<textarea name="details" rows="2" maxlength="1000">${a.details || ''}</textarea>`)}
      ${field('Interne Notiz (z. B. Lieferant, Material, Maschine)', html`<textarea name="notes" rows="2" maxlength="1000">${a.notes || ''}</textarea>`)}
    </form></section>
    <div class="actions">
      ${!isNew ? html`<button type="button" class="btn danger ghost" data-action="article-delete">Löschen</button>` : ''}
      <button type="button" class="btn primary" data-action="article-save">Speichern</button>
    </div>
    <p class="muted small">Preisänderungen gelten für neue Belege. Bereits erstellte Belege bleiben unverändert.</p>`;
  }

  async function articleAction(action, a, isNew) {
    if (action === 'article-save') {
      const fd = new FormData($('#article-form'));
      const g = (k) => String(fd.get(k) || '').trim();
      const price = g('price') ? M.parseInput(g('price'), 4) : null;
      if (!g('name')) { UI.toast('Bitte eine Bezeichnung eingeben.', 'error'); return; }
      if (g('price') && (price === null || price < 0n)) { UI.toast('Der Preis ist ungültig.', 'error'); return; }
      Object.assign(a, { type: g('type') || 'service', name: g('name'), number: g('number'), unit: g('unit') || 'H87', price: price === null ? '' : M.toCanonical(price, 4), taxRate: g('taxRate') || '19', details: g('details'), notes: g('notes') });
      if (numberTaken(state.articles, a)) { UI.toast(`Die Artikelnummer ${a.number} ist bereits vergeben.`, 'error'); return; }
      if (!a.number) a.number = await K.nextStammNumber('article');
      a.updatedAt = nowIso();
      if (isNew) { a.createdAt = a.updatedAt; state.articles.push(a); }
      await K.saveArticle(a);
      state.pendingArticle = null;
      UI.toast(`Artikel ${a.number} gespeichert.`, 'success');
      location.hash = '#/artikel';
    } else if (action === 'article-delete') {
      if (!(await UI.confirm('Artikel löschen?', 'Bereits erstellte Belege behalten ihre Positionen.', 'Löschen', true))) return;
      state.articles = state.articles.filter((x) => x.id !== a.id);
      await state.db.delete('articles', a.id);
      UI.toast('Artikel gelöscht.');
      location.hash = '#/artikel';
    }
  }

  /* ------------------------------------------------------------------ Einstellungen */
  function viewSettings() {
    const s = state.settings;
    const dz = s.design;
    const c = s.company;
    const lf = L.LEGAL_FORMS[c.legalForm] || L.LEGAL_FORMS.einzel;
    const ibanValid = !c.iban || L.isValidIban(c.iban);
    const ta = (name, value, rows = 3) => html`<textarea name="${name}" rows="${rows}" maxlength="2000">${value}</textarea>`;
    return html`<form id="settings-form" class="settings" autocomplete="off" novalidate>
      <section class="card">
        <h2>Ihr Unternehmen</h2>
        <div class="grid">
          ${field(lf.person ? 'Ihr Name oder Geschäftsbezeichnung *' : lf.suffix ? `Firma mit Rechtsformzusatz (z. B. „${lf.suffixText}“) *` : 'Name / Firma *', input('name="company.name" maxlength="140" required', c.name), 'span-2')}
          ${field('Rechtsform', html`<select name="company.legalForm" data-rerender-settings>${Object.entries(L.LEGAL_FORMS).map(([k, v]) => opt(k, v.label, c.legalForm))}</select>`)}
          ${field(lf.person ? 'Inhaber/in (Vor- und Nachname)' : 'Inhaber/in (optional)', input('name="company.owner" maxlength="100"', c.owner))}
          ${field('Straße und Hausnummer *', input('name="company.street" maxlength="100"', c.street), 'span-2')}
          ${field('PLZ *', input('name="company.zip" maxlength="12"', c.zip))}
          ${field('Ort *', input('name="company.city" maxlength="80"', c.city))}
          ${field('Land', html`<select name="company.country">${countryOptions(c.country)}</select>`)}
          ${field('Telefon', input('name="company.phone" maxlength="40"', c.phone))}
          ${field('E-Mail', input('name="company.email" type="email" maxlength="120"', c.email))}
          ${field('Website', input('name="company.web" maxlength="120"', c.web))}
          ${field('Ansprechpartner (für XRechnung)', input('name="company.contactName" maxlength="100"', c.contactName))}
        </div>
        ${lf.person ? html`<p class="hint">Kleingewerbe bzw. Einzelunternehmen ohne Handelsregister: Auf Rechnungen muss Ihr <b>vollständiger Vor- und Nachname</b> stehen (§ 14 Abs. 4 Nr. 1 UStG). Eine Geschäftsbezeichnung ist erlaubt, z. B. Name „Laserwerk“ und Inhaber/in „Max Mustermann“ – dann druckt die App beides. Zusätze wie „e. K.“ oder „GmbH“ sind ohne Handelsregistereintrag nicht erlaubt.</p>` : ''}
        ${L.legalFormIssue(c) ? html`<p class="notice warn small">${L.legalFormIssue(c)}</p>` : ''}
      </section>
      <section class="card" id="design-card">
        <h2>Corporate Design</h2>
        <p class="muted small">So sehen Ihre Angebote, Aufträge und Rechnungen aus. Sie können alles jederzeit ändern – es gilt für alle neuen Belege. Bereits erstellte Belege behalten ihr damaliges Aussehen (Unveränderbarkeit).</p>
        <div class="logo-row">
          ${c.logo ? html`<img class="logo-preview" src="${c.logo}" alt="Logo-Vorschau">` : html`<span class="muted small">Kein Logo</span>`}
          <button type="button" class="btn small" data-action="logo-pick">Logo wählen …</button>
          ${c.logo ? html`<button type="button" class="btn small ghost" data-action="logo-remove">Entfernen</button>` : ''}
        </div>
        <div class="grid">
          ${field('Hauptfarbe', input('name="design.accent" type="color" data-design', dz.accent))}
          ${field('Schrift', html`<select name="design.font" data-design>${opt('sans', 'Modern (Inter)', dz.font)}${opt('serif', 'Klassisch (Caladea, mit Serifen)', dz.font)}</select>`)}
          ${field('Logo-Position', html`<select name="design.logoPos" data-design>${opt('right', 'rechts', dz.logoPos)}${opt('left', 'links', dz.logoPos)}${opt('center', 'mittig', dz.logoPos)}</select>`)}
          ${field('Logo-Größe', html`<select name="design.logoSize" data-design>${opt('S', 'klein', dz.logoSize)}${opt('M', 'mittel', dz.logoSize)}${opt('L', 'groß', dz.logoSize)}</select>`)}
        </div>
        <div class="swatches" aria-label="Farbvorschläge">${SWATCHES.map(([hex, label]) => html`<button type="button" class="swatch" data-action="design-swatch" data-swatch="${hex}" title="${label}" aria-label="Farbe ${label}"></button>`)}</div>
        <label class="check"><input type="checkbox" name="design.showName" data-design${dz.showName ? raw(' checked') : ''}> Firmennamen im Briefkopf anzeigen (abschalten, wenn er schon im Logo steht)</label>
        <label class="check"><input type="checkbox" name="design.appColor" data-design${dz.appColor ? raw(' checked') : ''}> Farbe auch für die App-Oberfläche verwenden</label>
        <div id="design-warn">${designWarning(dz.accent)}</div>
        <h3>Vorschau</h3>
        <div class="paper-wrap design-preview" id="design-preview">${designPreview(s)}</div>
        <button type="button" class="btn small" data-action="design-pdf">Muster-PDF ansehen</button>
      </section>
      <section class="card">
        <h2>Mehrwertsteuer</h2>
        <div class="choice" role="radiogroup" aria-label="Mehrwertsteuer auf Rechnungen">
          <label class="choice-opt"><input type="radio" name="tax.vatMode" value="none"${s.tax.kleinunternehmer ? raw(' checked') : ''}>
            <span><b>Ohne Mehrwertsteuer</b> – Kleinunternehmerregelung (§ 19 UStG), typisch für ein Kleingewerbe. Auf jeder Rechnung steht: „${L.KU_TEXT}“</span></label>
          <label class="choice-opt"><input type="radio" name="tax.vatMode" value="standard"${s.tax.kleinunternehmer ? '' : raw(' checked')}>
            <span><b>Mit Mehrwertsteuer</b> (19 % bzw. 7 %) – Regelbesteuerung</span></label>
        </div>
        <p class="hint">Ohne Mehrwertsteuer dürfen Sie abrechnen, wenn Sie beim Finanzamt die <b>Kleinunternehmerregelung</b> gewählt haben (Fragebogen zur steuerlichen Erfassung) und Ihr Umsatz im Vorjahr höchstens 25.000 € und im laufenden Jahr höchstens 100.000 € beträgt. Das ist bei Kleingewerben üblich – das Kleingewerbe allein befreit aber nicht von der Mehrwertsteuer. Die App überwacht die Grenzen auf der Übersicht. E-Rechnungen müssen Sie dann nicht ausstellen, aber empfangen können.</p>
        <div class="grid">
          ${field('Steuernummer (vom Finanzamt)', input('name="company.taxNumber" maxlength="20" placeholder="z. B. 12/345/67890"', c.taxNumber))}
          ${field('USt-IdNr.', input('name="company.vatId" maxlength="20" placeholder="DE123456789"', c.vatId))}
          ${s.tax.kleinunternehmer ? field('Vorjahresumsatz (optional, für die Grenzprüfung)', input('name="tax.prevYearRevenue" inputmode="decimal" placeholder="z. B. 18.500"', s.tax.prevYearRevenue)) : ''}
        </div>
        <p class="muted small">Nicht die persönliche Steuer-Identifikationsnummer (11 Ziffern) verwenden – sie gehört nicht auf Rechnungen.</p>
        ${lf.register ? html`<div class="grid">
          ${field('Registergericht', input('name="company.registerCourt" maxlength="80" placeholder="z. B. Amtsgericht München"', c.registerCourt))}
          ${field('Registernummer', input('name="company.registerNumber" maxlength="40" placeholder="z. B. HRB 123456"', c.registerNumber))}
          ${lf.directors ? field('Geschäftsführung / Vorstand (alle Namen)', input('name="company.managingDirectors" maxlength="200"', c.managingDirectors), 'span-2') : ''}
        </div>` : ''}
      </section>
      <section class="card">
        <h2>Bankverbindung</h2>
        <div class="grid">
          ${field('Kontoinhaber', input('name="company.accountHolder" maxlength="70"', c.accountHolder))}
          ${field('Bank', input('name="company.bankName" maxlength="80"', c.bankName))}
          ${field('IBAN', input(`name="company.iban" maxlength="42" autocapitalize="characters"${ibanValid ? '' : ' class="invalid"'}`, c.iban ? L.formatIban(c.iban) : ''))}
          ${field('BIC (optional)', input('name="company.bic" maxlength="11" autocapitalize="characters"', c.bic))}
        </div>
        ${!ibanValid ? html`<p class="notice error small">Die IBAN ist ungültig (Prüfziffer).</p>` : ''}
        <label class="check"><input type="checkbox" name="invoice.giroCode"${s.invoice.giroCode !== false ? raw(' checked') : ''}> GiroCode (QR-Code für Überweisungen) auf Rechnungen drucken</label>
      </section>
      <section class="card">
        <h2>Nummernkreise</h2>
        <p class="muted small">Jede Rechnungsnummer wird genau einmal vergeben (§ 14 Abs. 4 Nr. 4 UStG). Nutzen Sie die App auf iPhone und Mac, geben Sie jedem Gerät ein eigenes Kürzel – so entstehen getrennte Nummernkreise ohne doppelte Nummern.</p>
        <div class="grid">
          ${field('Präfix Rechnungen', input('name="invoice.prefix" maxlength="10"', s.invoice.prefix))}
          ${field('Präfix Angebote', input('name="invoice.offerPrefix" maxlength="10"', s.invoice.offerPrefix))}
          ${field('Präfix Auftragsbestätigungen', input('name="invoice.orderPrefix" maxlength="10"', s.invoice.orderPrefix))}
          ${field('Stellen der laufenden Nummer', input('name="invoice.digits" inputmode="numeric" maxlength="1"', s.invoice.digits))}
          ${field('Geräte-Kürzel (optional)', input('name="invoice.deviceCode" maxlength="4" placeholder="z. B. M oder I" autocapitalize="characters"', s.invoice.deviceCode))}
          ${field('Nächste Rechnungsnummer (' + today().slice(0, 4) + ')', input('name="nextNumber" inputmode="numeric" maxlength="6"', (state.meta[K.counterKey('invoice', today().slice(0, 4))] || 0) + 1))}
        </div>
        <label class="check"><input type="checkbox" name="invoice.yearInNumber"${s.invoice.yearInNumber ? raw(' checked') : ''}> Jahreszahl in der Nummer (Zähler beginnt jedes Jahr neu)</label>
        <p>Nächste Nummern: Rechnung <b id="number-preview">${K.nextNumberPreview('invoice')}</b> · Angebot <b id="number-preview-offer">${K.nextNumberPreview('offer')}</b> · Auftrag <b id="number-preview-order">${K.nextNumberPreview('order')}</b></p>
      </section>
      <section class="card">
        <h2>Vorgaben für neue Belege</h2>
        <div class="grid">
          ${field('Zahlungsziel (Tage)', input('name="invoice.paymentDays" inputmode="numeric" maxlength="3"', s.invoice.paymentDays))}
          ${field('Zahlungsart', html`<select name="invoice.paymentMeans">${Object.entries(L.PAYMENT_MEANS).map(([k, p]) => opt(k, p.label, s.invoice.paymentMeans))}</select>`)}
          ${field('Einheit', html`<select name="invoice.defaultUnit">${L.UNITS.map(([k, l]) => opt(k, l, s.invoice.defaultUnit))}</select>`)}
          ${field('Steuersatz', html`<select name="invoice.defaultRate">${L.STANDARD_RATES.map((r) => opt(r, r + ' %', s.invoice.defaultRate))}</select>`)}
          ${field('Angebote gültig für (Tage)', input('name="offer.validDays" inputmode="numeric" maxlength="3"', s.offer.validDays))}
          ${field('Fertigstellung nach Auftrag (Tage)', input('name="order.leadDays" inputmode="numeric" maxlength="3"', s.order.leadDays))}
        </div>
        <details><summary>Texte für Rechnungen, Angebote und Auftragsbestätigungen</summary>
          ${field('Rechnung – Einleitung', ta('invoice.introText', s.invoice.introText))}
          ${field('Rechnung – Schluss', ta('invoice.closingText', s.invoice.closingText, 2))}
          ${field('Angebot – Einleitung', ta('offer.introText', s.offer.introText))}
          ${field('Angebot – Schluss', ta('offer.closingText', s.offer.closingText, 2))}
          ${field('Auftragsbestätigung – Einleitung', ta('order.introText', s.order.introText))}
          ${field('Auftragsbestätigung – Schluss', ta('order.closingText', s.order.closingText, 2))}
        </details>
      </section>
      <section class="card">
        <h2>E-Mail-Vorlagen</h2>
        <p class="muted small">Platzhalter: {nummer} {datum} {betrag} {kunde} {firma} {gueltig} {termin} {faellig}</p>
        <details><summary>Vorlagen bearbeiten</summary>
          ${field('Angebot – Betreff', input('name="mail.offerSubject" maxlength="200"', s.mail.offerSubject))}
          ${field('Angebot – Text', ta('mail.offerBody', s.mail.offerBody, 5))}
          ${field('Auftragsbestätigung – Betreff', input('name="mail.orderSubject" maxlength="200"', s.mail.orderSubject))}
          ${field('Auftragsbestätigung – Text', ta('mail.orderBody', s.mail.orderBody, 5))}
          ${field('Rechnung – Betreff', input('name="mail.invoiceSubject" maxlength="200"', s.mail.invoiceSubject))}
          ${field('Rechnung – Text', ta('mail.invoiceBody', s.mail.invoiceBody, 5))}
        </details>
      </section>
      <div class="actions sticky"><span class="muted small" id="settings-state"></span><button type="button" class="btn primary" data-action="settings-save">Einstellungen speichern</button></div>
    </form>`;
  }

  function readSettingsForm(form) {
    const s = K.clone(state.settings);
    for (const el of $$('[name]', form)) {
      const name = el.name;
      if (name === 'nextNumber') continue;
      const [group, key] = name.split('.');
      if (!s[group]) continue;
      if (el.type === 'radio' && !el.checked) continue;
      let v = el.type === 'checkbox' ? el.checked : String(el.value).trim();
      if (name === 'tax.vatMode') { s.tax.kleinunternehmer = v === 'none'; continue; }
      if (name === 'company.iban') v = L.normalizeIban(v);
      if (name === 'company.bic') v = String(v).replace(/\s/g, '').toUpperCase();
      if (name === 'company.vatId') v = L.normalizeVatId(v);
      if (name === 'invoice.deviceCode') v = String(v).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (/^invoice\.(prefix|offerPrefix|orderPrefix)$/.test(name)) v = String(v).replace(/[^A-Za-z0-9_]/g, '').toUpperCase();
      if (name === 'invoice.digits') v = Math.min(Math.max(Number(v) || 4, 1), 8);
      if (name === 'invoice.paymentDays') v = /^\d{1,3}$/.test(v) ? Number(v) : 14;
      if (name === 'offer.validDays') v = /^\d{1,3}$/.test(v) ? Number(v) : 30;
      if (name === 'order.leadDays') v = /^\d{1,3}$/.test(v) ? Number(v) : 14;
      s[group][key] = v;
    }
    s.company.logo = state.settings.company.logo;
    s.design = K.sanitizeDesign(s.design);
    return s;
  }

  /* ------------------------------------------------------------------ Corporate Design */
  const SWATCHES = [['#1f4e79', 'Blau'], ['#0f766e', 'Petrol'], ['#2f6b2f', 'Grün'], ['#8a1c2b', 'Bordeaux'], ['#b45309', 'Kupfer'], ['#6b21a8', 'Violett'], ['#334155', 'Anthrazit'], ['#111111', 'Schwarz']];

  function designWarning(accent) {
    return U.contrastRatio(accent, '#ffffff') < 3
      ? html`<p class="notice warn small">Diese Farbe ist sehr hell – Firmenname und Linien sind auf weißem Papier schlecht lesbar. Wählen Sie lieber einen dunkleren Ton.</p>` : '';
  }

  /** Musterbeleg für die Vorschau mit den (noch nicht gespeicherten) Einstellungen. */
  function sampleDoc(s) {
    const year = today().slice(0, 4);
    const inv = K.newDraft('invoice', {
      number: `RE-${year}-0001`, status: 'final', taxMode: s.tax.kleinunternehmer ? 'kleinunternehmer' : 'standard',
      introText: s.invoice.introText, closingText: s.invoice.closingText,
      items: [
        K.newItem({ name: 'Gravur auf bereitgestelltem Material', details: 'Logo, 40 × 20 mm', quantity: '20', unit: 'H87', price: '12.5', taxRate: '19', articleNo: 'A-0001' }),
        K.newItem({ name: 'Holzbrett Eiche', quantity: '5', unit: 'H87', price: '24.9', taxRate: '19', articleNo: 'A-0002' }),
      ],
    });
    const buyer = { number: 'K-0001', name: 'Beispiel GmbH', contact: 'Frau Muster', street: 'Hauptstraße 5', zip: '20095', city: 'Hamburg', country: 'DE' };
    const seller = Object.assign({ name: 'Ihr Name', street: 'Musterstraße 1', zip: '12345', city: 'Musterstadt' }, Object.fromEntries(Object.entries(s.company).filter(([, v]) => v)));
    return { inv, seller, buyer, totals: C.computeInvoice(inv) };
  }

  function designPreview(s) {
    const dz = s.design;
    return RA.preview.render(sampleDoc(s), { draft: false, einvoice: true, logo: s.company.logo, giroCode: s.invoice.giroCode !== false, accent: dz.accent, font: dz.font, logoPos: dz.logoPos, logoSize: dz.logoSize, showName: dz.showName });
  }

  function updateDesignPreview() {
    const form = $('#settings-form');
    const box = $('#design-preview');
    if (!form || !box) return;
    const s = readSettingsForm(form);
    box.innerHTML = String(designPreview(s));
    const w = $('#design-warn');
    if (w) w.innerHTML = String(designWarning(s.design.accent));
    fitPapers(box.parentNode);
  }

  async function designPdf() {
    const s = readSettingsForm($('#settings-form'));
    const dz = s.design;
    await UI.loadPdfLibs();
    const bytes = await UI.busy('Muster-PDF wird erstellt …', () => RA.pdf.build(sampleDoc(s), {
      draft: true, accent: dz.accent, font: dz.font, logoPos: dz.logoPos, logoSize: dz.logoSize, showName: dz.showName, logo: s.company.logo, giroCode: false,
    }));
    UI.fileSheet({ bytes, name: 'Muster-Design.pdf', mime: 'application/pdf', title: 'Muster-PDF', text: 'Beispiel mit Ihrem Design (als Entwurf gekennzeichnet).' });
  }

  function updateNumberPreviews() {
    const form = $('#settings-form');
    if (!form) return;
    const tmp = state.settings;
    state.settings = readSettingsForm(form);
    for (const [id, t] of [['#number-preview', 'invoice'], ['#number-preview-offer', 'offer'], ['#number-preview-order', 'order']]) {
      const p = $(id);
      if (p) p.textContent = K.nextNumberPreview(t);
    }
    state.settings = tmp;
  }

  async function saveSettingsFromForm() {
    const form = $('#settings-form');
    const s = readSettingsForm(form);
    if (s.company.iban && !L.isValidIban(s.company.iban)) { UI.toast('Die IBAN ist ungültig – bitte prüfen.', 'error'); return false; }
    if (s.company.email && !L.isValidEmail(s.company.email)) { UI.toast('Die E-Mail-Adresse ist ungültig.', 'error'); return false; }
    const kuChanged = s.tax.kleinunternehmer !== state.settings.tax.kleinunternehmer;
    state.settings = s;
    await K.saveSettings();
    const nn = $('[name="nextNumber"]', form);
    if (nn && /^\d{1,6}$/.test(nn.value) && Number(nn.value) >= 1) {
      const key = K.counterKey('invoice', today().slice(0, 4));
      const wanted = Number(nn.value) - 1;
      if (wanted !== (state.meta[key] || 0)) {
        await K.setMeta(key, wanted);
        await K.log('settings', null, `Nummernkreis ${key.replace('counter:', '')}: nächste Rechnungsnummer auf ${nn.value} gesetzt`);
      }
    }
    if (kuChanged) await K.log('settings', null, `Kleinunternehmerregelung ${s.tax.kleinunternehmer ? 'aktiviert' : 'deaktiviert'}`);
    UI.toast('Einstellungen gespeichert.', 'success');
    app().render();
    return true;
  }

  async function settingsAction(action, btn) {
    if (action === 'settings-save') return saveSettingsFromForm();
    if (action === 'design-swatch') {
      const inp = $('[name="design.accent"]');
      if (inp && btn) { inp.value = btn.dataset.swatch; updateDesignPreview(); const st = $('#settings-state'); if (st) st.textContent = 'Ungespeicherte Änderungen'; }
      return null;
    }
    if (action === 'design-pdf') return designPdf().catch((e) => UI.toast(e.message, 'error'));
    if (action === 'logo-pick') {
      const file = await UI.pickFile('image/*');
      if (!file) return null;
      try {
        const pending = readSettingsForm($('#settings-form'));
        pending.company.logo = await UI.imageToJpeg(file);
        state.settings = pending;
        await K.saveSettings();
        UI.toast('Logo übernommen.', 'success');
        app().render();
      } catch (e) { UI.toast(e.message, 'error'); }
    }
    if (action === 'logo-remove') {
      state.settings.company.logo = '';
      await K.saveSettings();
      app().render();
    }
    return null;
  }

  /* ------------------------------------------------------------------ Datensicherung & Archiv */
  function viewData() {
    const last = state.meta.lastBackup;
    return html`
    <section class="card">
      <h2>Datensicherung</h2>
      <p>Alle Daten liegen <b>nur auf diesem Gerät</b> (im Browser-Speicher). Es gibt keinen Server und keine Cloud – gut für den Datenschutz, aber Sie sind selbst für Sicherungen verantwortlich.</p>
      <p class="muted">Letzte Sicherung: ${last ? U.fmtDateTime(last) : 'noch nie'}</p>
      <div class="row gap wrap">
        <button type="button" class="btn primary" data-action="backup">Sicherung erstellen</button>
        <button type="button" class="btn" data-action="restore">Sicherung einspielen / Geräte abgleichen …</button>
      </div>
      <p class="muted small">iPhone ↔ Mac: Sicherung auf dem einen Gerät erstellen (z. B. in iCloud Drive speichern) und auf dem anderen mit „Zusammenführen“ einspielen.</p>
    </section>
    <section class="card">
      <h2>Archiv für die Aufbewahrung</h2>
      <p>Rechnungen müssen 8 Jahre aufbewahrt werden – in der Originalform, bei E-Rechnungen inklusive XML (§ 14b UStG, § 147 AO, GoBD). Angebote und Auftragsbestätigungen sind Handelsbriefe (6 Jahre). Das ZIP-Archiv enthält alle erstellten Belege als PDF, Rechnungen zusätzlich als XML.</p>
      <div class="row gap wrap"><button type="button" class="btn" data-action="archive">Archiv als ZIP erstellen</button>
      <button type="button" class="btn" data-action="csv">Rechnungsliste (CSV) für die Buchhaltung</button></div>
    </section>
    <section class="card">
      <h2>Speicher</h2>
      <p id="storage-info" class="muted">Speicherart: ${state.db.kind === 'indexeddb' ? 'IndexedDB' : state.db.kind === 'localstorage' ? 'localStorage' : 'nur Arbeitsspeicher (Daten gehen beim Schließen verloren!)'}</p>
      ${state.db.kind === 'localstorage' ? localStorageNotice() : ''}
      <button type="button" class="btn small" data-action="persist">Dauerhafte Speicherung anfordern</button>
    </section>
    <section class="card">
      <h2>Protokoll</h2>
      <ul class="log">${state.log.slice(0, 300).map((e) => html`<li><time>${U.fmtDateTime(e.ts)}</time> ${e.text}</li>`)}</ul>
      ${!state.log.length ? html`<p class="muted">Noch keine Einträge.</p>` : ''}
    </section>
    <section class="card danger-zone">
      <h2>Alle Daten löschen</h2>
      <p class="muted small">Nur sinnvoll, wenn Sie vorher ein Archiv bzw. eine Sicherung erstellt haben. Gesetzliche Aufbewahrungspflichten bleiben bestehen.</p>
      <button type="button" class="btn danger" data-action="wipe">Alle Daten auf diesem Gerät löschen …</button>
    </section>`;
  }

  /** localStorage (z. B. Safari bei lokal geöffneter Datei) ist auf ca. 5 MB begrenzt – Füllstand anzeigen. */
  function localStorageNotice() {
    const pct = Math.min(100, Math.round(((state.db.usage ? state.db.usage() : 0) / (5 * 1024 * 1024)) * 100));
    return html`<p class="notice ${pct >= 70 ? 'warn' : 'info'} small">Dieser Browser speichert hier nur in einem kleinen Speicher (ca. 5 MB), davon belegt: ${pct} %. Für den Dauerbetrieb die App besser über ihre Web-Adresse öffnen (iPhone: „Zum Home-Bildschirm“, Mac: „Zum Dock hinzufügen“) – dort ist viel mehr Platz. Datensicherungen funktionieren in beiden Fällen.</p>`;
  }

  async function storageInfo() {
    const el = $('#storage-info');
    if (!el || !navigator.storage) return;
    try {
      const [est, persisted] = await Promise.all([navigator.storage.estimate ? navigator.storage.estimate() : null, navigator.storage.persisted ? navigator.storage.persisted() : false]);
      const used = est && est.usage ? (est.usage / 1024 / 1024).toFixed(1) + ' MB belegt' : '';
      el.textContent += ` · ${used}${used ? ' · ' : ''}${persisted ? 'dauerhaft gespeichert ✓' : 'Speicherung nicht als dauerhaft markiert'}`;
    } catch (e) { /* optional */ }
  }

  async function exportBackup() {
    const data = K.backupData();
    const bytes = U.utf8(JSON.stringify(data, null, 1));
    await K.setMeta('lastBackup', nowIso());
    await K.log('backup', null, `Datensicherung erstellt (${state.docs.length} Belege, ${state.customers.length} Kunden, ${state.articles.length} Artikel)`);
    UI.fileSheet({ bytes, name: `rechnungen-sicherung-${today()}.json`, mime: 'application/json', title: 'Datensicherung bereit', text: 'Speichern Sie die Datei z. B. in „Dateien“/iCloud Drive oder auf dem Mac. Auf einem anderen Gerät können Sie sie unter „Datensicherung“ einspielen.' });
    if (state.view === 'daten') app().render();
  }

  async function importBackup(file) {
    let data;
    try { data = JSON.parse(await UI.readFile(file, 'text')); } catch (e) { UI.toast('Die Datei ist keine gültige Datensicherung.', 'error'); return; }
    if (!K.validBackup(data)) { UI.toast('Unbekanntes Format – bitte eine Sicherung dieser App wählen.', 'error'); return; }
    const docs = data.docs || data.invoices;
    const finals = docs.filter((i) => i.status !== 'draft').length;
    const choice = await UI.modal({
      title: 'Datensicherung einspielen',
      body: html`<p>Sicherung vom ${U.fmtDateTime(data.exportedAt)}: <b>${docs.length}</b> Belege (${finals} erstellt), <b>${data.customers.length}</b> Kunden, <b>${(data.articles || []).length}</b> Artikel.</p>
        <p><b>Zusammenführen</b> (empfohlen) ergänzt fehlende Belege, Kunden und Artikel – ideal, um iPhone und Mac abzugleichen. Erstellte Belege werden nie überschrieben.</p>
        <p><b>Ersetzen</b> löscht alle Daten auf diesem Gerät und übernimmt die Sicherung vollständig.</p>
        <label class="check"><input type="checkbox" id="imp-settings"> Auch Einstellungen (Firmendaten) übernehmen</label>`,
      actions: [
        { label: 'Abbrechen', value: null },
        { label: 'Ersetzen', value: () => ({ mode: 'replace', settings: true }), kind: 'danger' },
        { label: 'Zusammenführen', value: (w) => ({ mode: 'merge', settings: $('#imp-settings', w).checked }), kind: 'primary' },
      ],
    });
    if (!choice) return;
    if (choice.mode === 'replace' && !(await UI.confirm('Wirklich ersetzen?', 'Alle Belege, Kunden, Artikel und Einstellungen auf diesem Gerät werden durch die Sicherung ersetzt.', 'Ersetzen', true))) return;
    const report = await UI.busy('Daten werden übernommen …', () => K.applyBackup(data, choice));
    await K.log('import', null, `Datensicherung eingespielt (${choice.mode === 'merge' ? 'zusammengeführt' : 'ersetzt'}): ${report.added} neu, ${report.updated} aktualisiert, ${report.conflicts.length} Konflikte`);
    await UI.modal({
      title: 'Datensicherung eingespielt',
      body: html`<p>${report.added} Datensätze neu, ${report.updated} aktualisiert.</p>
        ${report.conflicts.length ? html`<p class="notice warn">Konflikte (lokale Version behalten):</p><ul>${report.conflicts.map((c) => html`<li>${c}</li>`)}</ul>` : ''}`,
    });
    app().render();
  }

  function csvCell(v) {
    let s = String(v === null || v === undefined ? '' : v);
    if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-\d+(,\d+)?$/.test(s))) s = "'" + s;
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  async function exportCsv() {
    const finals = K.docsOfType('invoice').filter((i) => i.status !== 'draft').sort((a, b) => (a.date + a.number).localeCompare(b.date + b.number));
    if (!finals.length) { UI.toast('Noch keine festgeschriebenen Rechnungen vorhanden.'); return; }
    const dec = (v) => M.toFixed(v, 2, 2).replace('.', ',');
    const rows = [['Rechnungsnummer', 'Art', 'Rechnungsdatum', 'Leistungsdatum/-zeitraum', 'Kunde', 'Kundennummer', 'Land', 'USt-IdNr. Kunde', 'Steuerfall',
      'Netto', 'USt. 19 %', 'USt. 7 %', 'USt. gesamt', 'Brutto', 'Status', 'Bezahlt am', 'Bezug']];
    for (const d of finals) {
      const t = C.computeInvoice(d);
      const sign = d.kind === 'cancellation' ? -1n : 1n;
      const taxAt = (r) => t.breakdown.filter((g) => g.rate === r).reduce((s, g) => s + g.tax, 0n) * sign;
      const b = d.buyer || {};
      rows.push([d.number, d.kind === 'cancellation' ? 'Stornorechnung' : 'Rechnung', U.fmtDate(d.date), C.serviceText(d).value, b.name, b.number, b.country, b.vatId,
        (L.TAX_MODES[d.taxMode] || {}).label, dec(t.net * sign), dec(taxAt(1900n)), dec(taxAt(700n)), dec(t.tax * sign), dec(t.gross * sign),
        C.displayStatus(d, today()).label, d.paidAt ? U.fmtDate(d.paidAt) : '',
        d.cancels ? d.cancels.number : d.cancelledBy ? 'storniert durch ' + d.cancelledBy.number : d.source ? d.source.number : '']);
    }
    const csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
    await K.log('export', null, `Rechnungsliste (CSV) mit ${finals.length} Rechnungen exportiert`);
    UI.fileSheet({ bytes: U.utf8(csv), name: `rechnungsausgangsbuch-${today()}.csv`, mime: 'text/csv', title: 'Rechnungsliste bereit', text: 'Öffnet sich in Excel, Numbers oder LibreOffice. Ideal für EÜR, Umsatzsteuer-Voranmeldung und die Steuerberatung.' });
  }

  async function exportArchive() {
    const finals = state.docs.filter((d) => d.status !== 'draft').sort((a, b) => (a.number < b.number ? -1 : 1));
    if (!finals.length) { UI.toast('Noch keine erstellten Belege vorhanden.'); return; }
    const folder = { invoice: 'Rechnungen', offer: 'Angebote', order: 'Auftragsbestaetigungen' };
    const zipBytes = await UI.busy(`Archiv mit ${finals.length} Belegen wird erstellt …`, async () => {
      await UI.loadPdfLibs();
      const files = [];
      for (const d of finals) {
        const type = K.typeOf(d);
        const base = `${folder[type]}/${d.date.slice(0, 4)}/${U.safeFileName(d.number)}`;
        files.push({ name: `${base}.pdf`, data: await K.buildPdf(d, false), date: d.finalizedAt });
        if (type === 'invoice') files.push({ name: `${base}_zugferd.xml`, data: X.buildCII(K.docFor(d), 'zugferd'), date: d.finalizedAt });
      }
      files.push({ name: 'datensicherung.json', data: JSON.stringify(K.backupData(), null, 1) });
      files.push({ name: 'LIESMICH.txt', data: `Belegarchiv, erstellt am ${U.fmtDateTime(nowIso())} mit der Rechnungen-App ${K.APP_VERSION}.\r\n\r\nRechnungen: PDF/A-3 mit eingebetteter E-Rechnung (ZUGFeRD/Factur-X EN 16931) und die XML-Daten. Aufbewahrung 8 Jahre ab Ende des Ausstellungsjahres (§ 14b UStG, § 147 AO).\r\nAngebote und Auftragsbestätigungen (Handelsbriefe): Aufbewahrung 6 Jahre (§ 257 HGB, § 147 AO).\r\nDie Datei datensicherung.json kann in der App wieder eingespielt werden.\r\n` });
      return RA.zip.create(files);
    });
    await K.log('archive', null, `Archiv (ZIP) mit ${finals.length} Belegen erstellt`);
    UI.fileSheet({ bytes: zipBytes, name: `belegarchiv-${today()}.zip`, mime: 'application/zip', title: 'Archiv bereit', text: 'Enthält alle erstellten Belege als PDF, Rechnungen zusätzlich als XML, sowie eine Datensicherung.' });
  }

  async function dataAction(action) {
    if (action === 'backup') return exportBackup();
    if (action === 'restore') { const f = await UI.pickFile('.json,application/json'); if (f) await importBackup(f); return null; }
    if (action === 'archive') return exportArchive().catch((e) => UI.toast(e.message, 'error'));
    if (action === 'csv') return exportCsv();
    if (action === 'persist') {
      const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false;
      UI.toast(ok ? 'Dauerhafte Speicherung ist aktiv.' : 'Der Browser hat abgelehnt. Tipp: App zum Home-Bildschirm bzw. Dock hinzufügen.', ok ? 'success' : 'warn');
      return app().render();
    }
    if (action === 'wipe') {
      const res = await UI.modal({
        title: 'Alle Daten löschen?',
        body: html`<p>Alle Belege, Kunden, Artikel und Einstellungen werden von diesem Gerät gelöscht. Zur Bestätigung bitte <b>LÖSCHEN</b> eingeben.</p><input id="wipe-confirm" autocomplete="off" aria-label="Bestätigung">`,
        actions: [{ label: 'Abbrechen', value: null }, { label: 'Endgültig löschen', kind: 'danger', value: (w) => $('#wipe-confirm', w).value.trim() }],
      });
      if (res !== 'LÖSCHEN') { if (res) UI.toast('Abgebrochen – Bestätigung stimmte nicht.'); return null; }
      for (const s of RA.store.STORES) await state.db.clear(s);
      await K.load();
      UI.toast('Alle Daten wurden gelöscht.');
      location.hash = '#/';
    }
    return null;
  }

  /* ------------------------------------------------------------------ E-Rechnung prüfen (Empfang) */
  let viewerResult = null;

  function viewCheck() {
    const r = viewerResult;
    return html`
    <section class="card">
      <h2>E-Rechnung anzeigen</h2>
      <p>Seit 2025 müssen alle Unternehmen E-Rechnungen empfangen können. Öffnen Sie hier eine <b>XRechnung</b> oder <b>ZUGFeRD/Factur-X</b> (XML oder PDF) – sie wird lesbar dargestellt. Die Datei verlässt Ihr Gerät nicht.</p>
      <button type="button" class="btn primary" data-action="check-open">Datei öffnen …</button>
      <p class="muted small">Bewahren Sie empfangene E-Rechnungen im Originalformat (XML bzw. PDF mit XML) auf – ein Ausdruck reicht nicht.</p>
    </section>
    ${r && r.error ? html`<p class="notice error">${r.error}</p>` : ''}
    ${r && r.data ? renderReceived(r) : ''}`;
  }

  function renderReceived(r) {
    const d = r.data;
    const V = RA.viewer;
    const cur = d.currency || 'EUR';
    const money = (s) => { const v = M.parseCanonical(s, 2); return v === null ? (s || '–') : M.fmtMoney(v, cur === 'EUR' ? '€' : cur); };
    const party = (p) => html`<div><strong>${p.name}</strong>${[p.street, p.street2, [p.zip, p.city].filter(Boolean).join(' '), p.country].filter(Boolean).map((l) => html`<br>${l}`)}
      ${p.vatId ? html`<br>USt-IdNr.: ${p.vatId}` : ''}${p.taxNo ? html`<br>Steuernr.: ${p.taxNo}` : ''}${p.legal ? html`<br>Register: ${p.legal}` : ''}
      ${p.contact || p.phone || p.email ? html`<br><span class="muted">${[p.contact, p.phone, p.email].filter(Boolean).join(' · ')}</span>` : ''}</div>`;
    return html`<section class="card received">
      <div class="card-head"><h2>${V.TYPE_CODES[d.typeCode] || 'Rechnung'} ${d.number}</h2>
        <button type="button" class="btn small" data-action="check-print">Drucken / PDF</button></div>
      <p class="muted small">Datei: ${r.fileName}${r.embedded ? ' (eingebettet: ' + r.embedded + ')' : ''} · Format: ${d.syntax} · Profil: ${d.profileLabel}</p>
      <div class="grid two">
        <div><h3>Rechnungssteller</h3>${party(d.seller)}</div>
        <div><h3>Rechnungsempfänger</h3>${party(d.buyer)}</div>
      </div>
      <dl class="kv">
        <dt>Rechnungsdatum</dt><dd>${U.fmtDate(d.date) || d.date}</dd>
        ${d.deliveryDate ? html`<dt>Leistungsdatum</dt><dd>${U.fmtDate(d.deliveryDate) || d.deliveryDate}</dd>` : ''}
        ${d.period.start ? html`<dt>Leistungszeitraum</dt><dd>${U.fmtDate(d.period.start)} – ${U.fmtDate(d.period.end)}</dd>` : ''}
        ${d.buyerReference ? html`<dt>Käuferreferenz</dt><dd>${d.buyerReference}</dd>` : ''}
        ${d.orderRef ? html`<dt>Bestellnummer</dt><dd>${d.orderRef}</dd>` : ''}
        ${d.preceding.number ? html`<dt>Bezug auf Rechnung</dt><dd>${d.preceding.number} ${d.preceding.date ? 'vom ' + (U.fmtDate(d.preceding.date) || d.preceding.date) : ''}</dd>` : ''}
      </dl>
      <div class="table-scroll"><table class="table">
        <thead><tr><th>Pos.</th><th>Bezeichnung</th><th class="r">Menge</th><th>Einheit</th><th class="r">Preis</th><th class="r">USt.</th><th class="r">Betrag</th></tr></thead>
        <tbody>${d.lines.map((l) => html`<tr><td>${l.id}</td><td>${l.name}${l.desc ? html`<div class="muted small">${l.desc}</div>` : ''}</td>
          <td class="r">${l.qty}</td><td>${L.unitLabel(l.unit)}</td><td class="r">${l.price}</td><td class="r">${l.rate ? l.rate + ' %' : (V.VAT_CATS[l.cat] || l.cat)}</td><td class="r">${money(l.net)}</td></tr>`)}</tbody>
      </table></div>
      <dl class="totals">
        <dt>Summe Positionen</dt><dd>${money(d.totals.lines)}</dd>
        ${d.totals.allowances ? html`<dt>Nachlässe</dt><dd>${money(d.totals.allowances)}</dd>` : ''}
        ${d.totals.charges ? html`<dt>Zuschläge</dt><dd>${money(d.totals.charges)}</dd>` : ''}
        ${d.vat.map((v) => html`<dt>${V.VAT_CATS[v.cat] || v.cat} ${v.rate ? v.rate + ' %' : ''} auf ${money(v.base)}${v.reason ? html`<br><span class="muted small">${v.reason}</span>` : ''}</dt><dd>${money(v.amount)}</dd>`)}
        <dt>Gesamt brutto</dt><dd>${money(d.totals.grand)}</dd>
        ${d.totals.prepaid ? html`<dt>Bereits gezahlt</dt><dd>${money(d.totals.prepaid)}</dd>` : ''}
        <dt class="grand">Zahlbetrag</dt><dd class="grand">${money(d.totals.due)}</dd>
      </dl>
      <h3>Zahlung</h3>
      ${d.payments.map((p) => html`<p>${V.PAYMENT_CODES[p.code] || 'Zahlungsart ' + p.code}${p.info ? ' – ' + p.info : ''}${p.iban ? html`<br>IBAN: <b>${L.formatIban(p.iban)}</b>` : ''}${p.bic ? ' · BIC: ' + p.bic : ''}${p.accountName ? ' · Inhaber: ' + p.accountName : ''}</p>`)}
      ${d.paymentReference ? html`<p>Verwendungszweck: <b>${d.paymentReference}</b></p>` : ''}
      ${d.terms.map((t) => html`<p>${t.text}${t.due ? html`<br>Fällig: <b>${U.fmtDate(t.due) || t.due}</b>` : ''}</p>`)}
      ${d.notes.length ? html`<h3>Hinweise</h3>${d.notes.map((n) => html`<p class="pre">${n}</p>`)}` : ''}
      <h3>Rechnerische Prüfung</h3>
      <ul class="checks">${d.checks.map((c) => html`<li class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'} ${c.text}</li>`)}</ul>
      <p class="muted small">Diese Ansicht prüft die Rechenwerte und wichtige Pflichtfelder. Eine vollständige formale Prüfung (Schematron) bieten z. B. die Validatoren der KoSIT.</p>
      <details><summary>XML-Quelltext anzeigen</summary><pre class="xml">${r.xml}</pre></details>
    </section>`;
  }

  async function checkOpen() {
    const file = await UI.pickFile('.xml,.pdf,application/xml,text/xml,application/pdf');
    if (!file) return;
    viewerResult = { fileName: file.name };
    try {
      let xml;
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        await UI.loadPdfLibs();
        const res = await UI.busy('PDF wird gelesen …', async () => RA.viewer.extractXmlFromPdf(await UI.readFile(file, 'bytes')));
        if (!res.xml) throw new Error('Im PDF wurde keine eingebettete E-Rechnung (XML) gefunden. Ein reines PDF ist keine E-Rechnung im Sinne des UStG.');
        xml = res.xml;
        viewerResult.embedded = res.name;
      } else {
        xml = await UI.readFile(file, 'text');
      }
      viewerResult.xml = xml;
      viewerResult.data = RA.viewer.parseXml(xml);
    } catch (e) {
      viewerResult.error = e.message;
    }
    app().render();
  }

  /* ------------------------------------------------------------------ Rechtliches & Hilfe */
  function viewLegal() {
    return html`<article class="card prose">
      <h2>Rechtliche Grundlagen (Stand: Dezember 2026)</h2>
      <p class="notice info">Diese App hilft, die gesetzlichen Anforderungen einzuhalten, ersetzt aber keine Steuerberatung. Für Sonderfälle (z. B. Anzahlungen, Bauleistungen, Differenzbesteuerung) bitte Ihre Steuerberatung fragen.</p>
      <h3>Pflichtangaben auf Rechnungen (§ 14 Abs. 4 UStG)</h3>
      <ol>
        <li>Vollständiger Name und Anschrift von Ihnen und Ihrem Kunden</li>
        <li>Steuernummer oder USt-IdNr.</li>
        <li>Ausstellungsdatum</li>
        <li>Fortlaufende, einmalige Rechnungsnummer</li>
        <li>Menge und Art der Lieferung bzw. Umfang und Art der Leistung</li>
        <li>Zeitpunkt der Lieferung/Leistung (Leistungsdatum oder -zeitraum)</li>
        <li>Entgelt aufgeschlüsselt nach Steuersätzen sowie vereinbarte Minderungen (z. B. Skonto)</li>
        <li>Steuersatz und Steuerbetrag – oder ein Hinweis auf die Steuerbefreiung</li>
        <li>Bei Handwerker-/Bauleistungen an Privatkunden: Hinweis auf deren 2-jährige Aufbewahrungspflicht</li>
      </ol>
      <p>Die App prüft diese Angaben vor dem Festschreiben und blockiert unvollständige Rechnungen.</p>
      <h3>Angebote und Auftragsbestätigungen</h3>
      <ul>
        <li>Sie sind keine Rechnungen, aber <b>Geschäftsbriefe</b>: Bei e. K., OHG, KG, GmbH, UG und AG gehören Firma, Rechtsform, Sitz, Registergericht, Registernummer und ggf. Geschäftsführer darauf – die App druckt sie in die Fußzeile.</li>
        <li>Ein Angebot ist bindend (§ 145 BGB); die App druckt die <b>Bindefrist</b> („gültig bis“, § 148 BGB).</li>
        <li>Gegenüber Privatkunden muss der <b>Gesamtpreis inklusive Umsatzsteuer</b> erkennbar sein (Preisangabenverordnung) – die Bruttosumme steht immer auf dem Beleg.</li>
        <li>Versendete Angebote und Auftragsbestätigungen sind Handelsbriefe: <b>6 Jahre</b> aufbewahren (§ 257 HGB, § 147 AO). Sie sind im ZIP-Archiv enthalten.</li>
        <li>Aus Angeboten und Aufträgen entstehen Rechnungen mit allen Pflichtangaben; die Auftragsnummer wird in der E-Rechnung als Auftragsreferenz (BT-14) übergeben.</li>
      </ul>
      <h3>Kleingewerbe – und der Unterschied zum Kleinunternehmer</h3>
      <p><b>Kleingewerbe</b> bedeutet: Sie betreiben ein Gewerbe ohne Eintrag im Handelsregister (kein Kaufmann im Sinne des HGB). Sie treten mit Ihrem <b>Vor- und Nachnamen</b> auf, optional mit Geschäftsbezeichnung; Zusätze wie „e. K.“ oder „GmbH“ sind nicht erlaubt. Für Rechnungen gelten dieselben Pflichtangaben wie für alle Unternehmen (§ 14 UStG).</p>
      <p>Die <b>Kleinunternehmerregelung</b> (§ 19 UStG) ist dagegen eine <b>Umsatzsteuer-Regel</b>: Sie gilt nur, wenn Sie sie beim Finanzamt gewählt haben und die Umsatzgrenzen einhalten. Ein Kleingewerbe kann Kleinunternehmer sein – muss es aber nicht. Ohne Kleinunternehmerregelung weisen Sie ganz normal Umsatzsteuer aus.</p>
      <h3>Kleinunternehmer (§ 19 UStG, § 34a UStDV)</h3>
      <p>Seit 1.1.2025 gelten die Grenzen 25.000 € (Vorjahr) und 100.000 € (laufendes Jahr). Wird im laufenden Jahr die 100.000-€-Grenze überschritten, gilt ab diesem Umsatz die Regelbesteuerung. Rechnungen brauchen einen Hinweis auf die Steuerbefreiung – die App setzt: „${L.KU_TEXT}“ Kleinunternehmer dürfen weiterhin Papier- oder PDF-Rechnungen ausstellen.</p>
      <h3>Kleinbetragsrechnungen (§ 33 UStDV)</h3>
      <p>Bis 250 € brutto genügen vereinfachte Angaben (z. B. keine Kundenanschrift). Gilt nicht für innergemeinschaftliche Lieferungen und Reverse-Charge-Fälle.</p>
      <h3>Besondere Steuerfälle</h3>
      <ul>
        <li><b>Reverse Charge</b> (§ 13b UStG): Hinweis „Steuerschuldnerschaft des Leistungsempfängers“; bei EU-Kunden beide USt-IdNrn. (§ 14a UStG) und Meldung in der Zusammenfassenden Meldung.</li>
        <li><b>Innergemeinschaftliche Lieferung</b>: Hinweis auf die Steuerfreiheit und beide USt-IdNrn.</li>
        <li><b>Ausfuhr</b> in Drittländer: Hinweis auf die Steuerfreiheit, Ausfuhrnachweis aufbewahren.</li>
        <li><b>Steuerfreie Leistungen</b> (§ 4 UStG): Befreiungsvorschrift angeben.</li>
      </ul>
      <h3>E-Rechnungspflicht (Wachstumschancengesetz)</h3>
      <ul>
        <li><b>Seit 1.1.2025:</b> Alle Unternehmen müssen E-Rechnungen empfangen können (dafür gibt es „E-Rechnung prüfen“).</li>
        <li><b>Bis 31.12.2026:</b> Papier- und PDF-Rechnungen sind noch erlaubt (PDF mit Zustimmung des Empfängers).</li>
        <li><b>2027:</b> Pflicht zur Ausstellung bei über 800.000 € Vorjahresumsatz; darunter Übergang bis Ende 2027.</li>
        <li><b>Ab 1.1.2028:</b> Pflicht für alle inländischen B2B-Umsätze.</li>
        <li><b>Ausnahmen:</b> Rechnungen an Privatkunden, Kleinunternehmer (dürfen aber), Kleinbeträge bis 250 €, Fahrausweise.</li>
      </ul>
      <p>Zulässig sind Formate nach EN 16931: <b>XRechnung</b> und <b>ZUGFeRD ab Version 2.0.1</b> (nicht die Profile MINIMUM und BASIC WL). Die Rechnungs-PDFs dieser App sind ZUGFeRD/Factur-X im Profil EN 16931 (PDF/A-3 mit eingebetteter XML). Bei hybriden Formaten sind laut BMF die XML-Daten maßgeblich – die App erzeugt Bild und XML aus denselben Daten. Angebote und Auftragsbestätigungen enthalten bewusst keine Rechnungs-XML.</p>
      <h3>Unveränderbarkeit und Aufbewahrung (GoBD, § 14b UStG, § 147 AO)</h3>
      <ul>
        <li>Belege werden beim Erstellen gesperrt, mit Zeitstempel und SHA-256-Prüfsumme versehen und protokolliert. Rechnungen korrigieren Sie per Stornorechnung.</li>
        <li>Aufbewahrungsfrist für Rechnungen: <b>8 Jahre</b> ab Ende des Ausstellungsjahres (seit 2025, Bürokratieentlastungsgesetz IV); Handelsbriefe 6 Jahre.</li>
        <li>E-Rechnungen im Originalformat (XML) aufbewahren. Nutzen Sie dafür das ZIP-Archiv und eine regelmäßige Datensicherung.</li>
        <li>Aufbewahrungsort: im Inland oder elektronisch in der EU (§ 14b Abs. 2 UStG) – prüfen Sie den Speicherort Ihres Cloud-Dienstes.</li>
        <li>Rechnungen an Unternehmen innerhalb von 6 Monaten nach der Leistung ausstellen (§ 14 Abs. 2 UStG).</li>
      </ul>
      <h3>E-Mail-Versand</h3>
      <p>Die App öffnet Ihr Mail-Programm mit fertigem Text und angehängtem PDF. Ein Versand direkt aus der App würde einen Server bzw. Zugangsdaten zu Ihrem Postfach erfordern – darauf wird bewusst verzichtet. Senden Sie E-Rechnungen unverändert als PDF (oder XML); eine E-Mail ist als Übermittlungsweg zulässig.</p>
      <h3>Datenschutz (DSGVO)</h3>
      <p>Die App arbeitet vollständig lokal: keine Server, keine Cloud, keine Tracker, keine externen Schriften. Kundendaten bleiben auf Ihrem Gerät. Nur Sie entscheiden, wohin Sie PDFs und Sicherungen schicken. Kundendaten in Rechnungen dürfen wegen der Aufbewahrungspflicht nicht vorzeitig gelöscht werden (Art. 17 Abs. 3 DSGVO).</p>
    </article>
    <article class="card prose">
      <h2>So arbeiten Sie mit der App</h2>
      <ol>
        <li><b>Stammdaten:</b> Kunden (mit Kundennummer) sowie Artikel &amp; Leistungen (Material, Dienstleistung, Ware) anlegen.</li>
        <li><b>Angebot</b> erstellen und per E-Mail senden.</li>
        <li>Angenommen? <b>In Auftrag umwandeln</b> – mit Fertigstellungstermin. Der Auftrag erscheint in der <b>Produktion</b>; dort Positionen abhaken und <b>Etiketten</b> drucken.</li>
        <li>Nach Lieferung/Abholung: <b>In Rechnung umwandeln</b>, festschreiben, senden.</li>
      </ol>
      <h2>Installation</h2>
      <h3>iPhone / iPad</h3>
      <ol><li>Die App-Adresse in <b>Safari</b> öffnen.</li><li>Auf <b>Teilen</b> tippen → <b>„Zum Home-Bildschirm“</b>.</li><li>Ab jetzt über das Symbol starten – funktioniert auch offline.</li></ol>
      <h3>Mac</h3>
      <ol><li>In <b>Safari</b> öffnen → Menü <b>Ablage → „Zum Dock hinzufügen“</b> (ab macOS 14). Alternativ in Chrome/Edge: „App installieren“.</li><li>Oder einfach die Datei <code>index.html</code> im Browser öffnen.</li></ol>
      <p class="muted">Jedes Gerät hat seinen eigenen Datenbestand. Abgleich über „Datensicherung → Zusammenführen“.</p>
      <h2>Über</h2>
      <p>Rechnungen-App ${K.APP_VERSION} · Open Source (MIT-Lizenz). Verwendet pdf-lib und fontkit (MIT), qrcode-generator (MIT) und die Schrift Inter (SIL Open Font License).</p>
    </article>`;
  }

  function viewMore() {
    const links = [
      ['#/artikel', 'Artikel & Leistungen', 'Materialien, Dienstleistungen und Waren mit Preisen'],
      ['#/pruefen', 'E-Rechnung prüfen', 'Empfangene XRechnung/ZUGFeRD lesbar anzeigen'],
      ['#/einstellungen', 'Einstellungen', 'Firmendaten, Steuer, Bank, Nummernkreise, Texte, E-Mail'],
      ['#/daten', 'Datensicherung & Archiv', 'Sichern, Geräte abgleichen, ZIP-Archiv, CSV, Protokoll'],
      ['#/recht', 'Rechtliches & Hilfe', 'Pflichtangaben, E-Rechnung, GoBD, Installation'],
    ];
    return html`<div class="list card">${links.map(([h, t, s]) => html`<a class="list-row" href="${h}"><div class="lr-main"><strong>${t}</strong><br><span class="muted small">${s}</span></div><div class="lr-amount">›</div></a>`)}</div>`;
  }

  async function newMenu() {
    const res = await UI.modal({
      title: 'Neuer Beleg',
      body: html`<p class="muted">Was möchten Sie erstellen?</p>`,
      actions: [
        { label: 'Abbrechen', value: null },
        { label: 'Angebot', value: 'angebot' },
        { label: 'Auftragsbestätigung', value: 'auftrag' },
        { label: 'Rechnung', value: 'rechnung', kind: 'primary' },
      ],
    });
    if (res) location.hash = '#/beleg/neu?typ=' + res;
  }

  /* ------------------------------------------------------------------ Aktionen verteilen */
  async function handleAction(action, btn) {
    const { parts } = app().parseHash();
    if (state.edit && $('#editor') && (action.startsWith('item-') || action.startsWith('draft-') || action === 'customer-quick')) return editorAction(action, btn);
    if (action.startsWith('prod-')) return prodAction(action, btn);
    if (/^(doc-|inv-|convert-|offer-|order-|note-)/.test(action)) { const d = K.docById(parts[1]); if (d) await detailAction(action, d); return null; }
    if (action.startsWith('customer-') && state.pendingCustomer) return customerAction(action, state.pendingCustomer.c, state.pendingCustomer.isNew);
    if (action.startsWith('article-') && state.pendingArticle) return articleAction(action, state.pendingArticle.a, state.pendingArticle.isNew);
    if (action.startsWith('settings-') || action.startsWith('logo-') || action.startsWith('design-')) return settingsAction(action, btn);
    if (['backup', 'restore', 'archive', 'csv', 'persist', 'wipe'].includes(action)) return dataAction(action);
    if (action === 'check-open') return checkOpen();
    if (action === 'check-print') { document.body.classList.add('print-received'); window.print(); setTimeout(() => document.body.classList.remove('print-received'), 500); }
    if (action === 'new-menu') return newMenu();
    return null;
  }

  RA.views = {
    viewDashboard, viewDocs, viewEditor, viewDetail, viewProduction, viewCustomers, viewCustomerEditor, viewArticles, viewArticleEditor,
    viewSettings, viewData, viewCheck, viewLegal, viewMore, storageInfo, fitPapers, updateDesignPreview,
    onEditorInput, onItemNameChange, applyCustomerDefaults, flushSave, readSettingsForm, updateNumberPreviews, handleAction,
  };
})(globalThis.RA = globalThis.RA || {});
