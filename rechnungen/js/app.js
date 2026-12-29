'use strict';
/* Navigation, Ereignisse und Start der App. */
(function (RA) {
  const U = RA.util;
  const UI = RA.ui;
  const K = RA.core;
  const V = RA.views;
  const { html } = U;
  const { state, DOC_TYPES } = K;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [p, query] = h.split('?');
    return { parts: p.split('/').filter(Boolean), params: new URLSearchParams(query || '') };
  }

  /** Corporate-Design-Farbe auf die App-Oberfläche übertragen (hell und dunkel). */
  function applyTheme() {
    const d = state.settings && state.settings.design;
    const root = document.documentElement;
    const props = ['--brand', '--brand-ink', '--brand-soft', '--brand-d', '--brand-d-soft'];
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!d || !d.appColor) {
      props.forEach((p) => root.style.removeProperty(p));
      if (meta) meta.setAttribute('content', '#1f4e79');
      return;
    }
    const c = d.accent;
    root.style.setProperty('--brand', c);
    root.style.setProperty('--brand-ink', U.contrastRatio(c, '#ffffff') >= 3 ? '#ffffff' : '#111111');
    root.style.setProperty('--brand-soft', U.mixHex(c, '#ffffff', 0.86));
    root.style.setProperty('--brand-d', U.mixHex(c, '#ffffff', 0.42));
    root.style.setProperty('--brand-d-soft', U.mixHex(c, '#182027', 0.7));
    if (meta) meta.setAttribute('content', c);
  }

  function setTitle(t) {
    document.title = t ? `${t} – Rechnungen` : 'Rechnungen';
    const el = $('#page-title');
    if (el) el.textContent = t || 'Übersicht';
  }

  const NAV_GROUPS = { belege: ['angebote', 'auftraege', 'rechnungen'], mehr: ['artikel', 'pruefen', 'einstellungen', 'daten', 'recht', 'mehr'] };

  function setActiveNav(key) {
    for (const a of $$('[data-nav]')) {
      const dn = a.dataset.nav;
      a.classList.toggle('active', dn === key || (NAV_GROUPS[dn] || []).includes(key));
    }
  }

  const navForType = (t) => ({ offer: 'angebote', order: 'auftraege', invoice: 'rechnungen' })[t];

  /** Navigiert zu einer Adresse; bei gleicher Adresse wird neu gezeichnet. */
  function go(hash) {
    if (location.hash === hash) { render(); window.scrollTo(0, 0); } else location.hash = hash;
  }

  function rerenderKeepScroll() {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  /* Zeichnen nacheinander ausführen: verhindert doppelte Entwürfe bei schnellen Klicks/Hash-Wechseln. */
  let rendering = null;
  let renderAgain = false;
  function render() {
    if (rendering) { renderAgain = true; return rendering; }
    rendering = (async () => {
      try {
        do { renderAgain = false; await renderOnce(); } while (renderAgain);
      } finally { rendering = null; }
    })();
    return rendering;
  }

  async function renderOnce() {
    const { parts, params } = parseHash();
    const view = $('#view');
    const [a, b] = parts;
    let content;
    let title;
    let nav = a || 'start';
    if (state.edit && !(a === 'beleg' && b === state.edit.id)) { await V.flushSave(); state.edit = null; }
    // Alte Adressen weiterleiten
    if (a === 'rechnungen') { location.replace('#/belege?typ=rechnung' + (params.toString() ? '&' + params : '')); return; }
    if (a === 'rechnung') { location.replace(b === 'neu' ? '#/beleg/neu?typ=rechnung' : '#/beleg/' + (b || '')); return; }
    state.view = a || 'start';
    if (a !== 'kunde') state.pendingCustomer = null;
    if (a !== 'artikel' || !b) state.pendingArticle = null;

    if (!a) { title = 'Übersicht'; content = V.viewDashboard(); nav = 'start'; }
    else if (a === 'belege') {
      const tt = K.typeBySlug(params.get('typ')) || DOC_TYPES.invoice;
      title = tt.plural; content = V.viewDocs(params); nav = navForType(tt.key);
    } else if (a === 'beleg' && b === 'neu') {
      const tt = K.typeBySlug(params.get('typ')) || DOC_TYPES.invoice;
      const draft = K.newDraft(tt.key);
      const cid = params.get('kunde');
      if (cid && K.customerById(cid)) { draft.customerId = cid; V.applyCustomerDefaults(draft, K.customerById(cid)); }
      state.docs.push(draft);
      await K.saveDoc(draft);
      location.replace('#/beleg/' + draft.id);
      return;
    } else if (a === 'beleg') {
      const d = K.docById(b);
      if (!d) { title = 'Nicht gefunden'; content = html`<p class="muted">Diesen Beleg gibt es nicht (mehr).</p>`; nav = 'rechnungen'; }
      else {
        const tt = DOC_TYPES[K.typeOf(d)];
        nav = navForType(tt.key);
        if (d.status === 'draft') {
          state.edit = d;
          title = d.kind === 'cancellation' ? 'Storno (Entwurf)' : `${tt.create} (Entwurf)`;
          content = V.viewEditor(d);
        } else {
          title = (d.kind === 'cancellation' ? 'Storno ' : (tt.short || tt.label) + ' ') + d.number;
          content = V.viewDetail(d);
        }
      }
    } else if (a === 'produktion') { title = 'Produktion'; content = V.viewProduction(params); }
    else if (a === 'kunden') { title = 'Kunden'; content = V.viewCustomers(params); }
    else if (a === 'kunde') {
      nav = 'kunden';
      if (b === 'neu') {
        state.pendingCustomer = state.pendingCustomer && state.pendingCustomer.isNew ? state.pendingCustomer : { c: { id: U.uid(), type: 'b2b', country: 'DE' }, isNew: true };
        title = 'Neuer Kunde'; content = V.viewCustomerEditor(state.pendingCustomer.c, true);
      } else {
        const c = K.customerById(b);
        state.pendingCustomer = c ? { c, isNew: false } : null;
        title = c ? `${c.number ? c.number + ' · ' : ''}${c.name}` : 'Nicht gefunden';
        content = c ? V.viewCustomerEditor(c, false) : html`<p class="muted">Kunde nicht gefunden.</p>`;
      }
    } else if (a === 'artikel' && b) {
      nav = 'artikel';
      if (b === 'neu') {
        state.pendingArticle = state.pendingArticle && state.pendingArticle.isNew ? state.pendingArticle : { a: { id: U.uid(), type: 'service', unit: 'H87', taxRate: String(state.settings.invoice.defaultRate || '19') }, isNew: true };
        title = 'Neuer Artikel'; content = V.viewArticleEditor(state.pendingArticle.a, true);
      } else {
        const art = K.articleById(b);
        state.pendingArticle = art ? { a: art, isNew: false } : null;
        title = art ? `${art.number ? art.number + ' · ' : ''}${art.name}` : 'Nicht gefunden';
        content = art ? V.viewArticleEditor(art, false) : html`<p class="muted">Artikel nicht gefunden.</p>`;
      }
    } else if (a === 'artikel') { title = 'Artikel & Leistungen'; content = V.viewArticles(params); }
    else if (a === 'einstellungen') { title = 'Einstellungen'; content = V.viewSettings(); }
    else if (a === 'daten') { title = 'Datensicherung & Archiv'; content = V.viewData(); }
    else if (a === 'pruefen') { title = 'E-Rechnung prüfen'; content = V.viewCheck(); }
    else if (a === 'recht') { title = 'Rechtliches & Hilfe'; content = V.viewLegal(); }
    else if (a === 'mehr') { title = 'Mehr'; content = V.viewMore(); }
    else { title = 'Übersicht'; content = V.viewDashboard(); nav = 'start'; }

    view.innerHTML = String(content);
    applyTheme();
    setTitle(title);
    setActiveNav(nav);
    if (a === 'daten') V.storageInfo();
    V.fitPapers(view);
    for (const el of $$('#editor [data-field="date"]')) el.dataset.prev = el.value;
  }

  function bindEvents() {
    window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

    document.addEventListener('input', (e) => {
      const el = e.target;
      if (el.closest('#editor')) V.onEditorInput(el);
      if (el.id === 'doc-search' || el.id === 'cust-search' || el.id === 'art-filter') {
        clearTimeout(state.searchTimer);
        state.searchTimer = setTimeout(() => {
          const base = el.dataset.base;
          const [path, query] = base.replace(/^#/, '').split('?');
          const params = new URLSearchParams(query || '');
          const cur = parseHash().params;
          if (cur.get('f')) params.set('f', cur.get('f'));
          if (el.value) params.set('q', el.value); else params.delete('q');
          history.replaceState(null, '', '#' + path + (params.toString() ? '?' + params : ''));
          const pos = el.selectionStart;
          render().then(() => { const n = $('#' + el.id); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
        }, 250);
      }
      if (el.closest('#settings-form')) {
        const st = $('#settings-state');
        if (st) st.textContent = 'Ungespeicherte Änderungen';
        if (el.matches('[data-design]')) V.updateDesignPreview();
      }
    });

    document.addEventListener('change', (e) => {
      const el = e.target;
      if (el.closest('#editor')) {
        V.onEditorInput(el);
        if (el.dataset.key === 'name' && V.onItemNameChange(el)) rerenderKeepScroll();
        if (el.dataset.field === 'customerId') V.applyCustomerDefaults(state.edit, K.customerById(el.value));
        if (el.hasAttribute('data-rerender')) rerenderKeepScroll();
      }
      if (el.matches('[data-rerender-settings]')) {
        state.settings = V.readSettingsForm($('#settings-form'));
        rerenderKeepScroll();
        const st = $('#settings-state');
        if (st) st.textContent = 'Ungespeicherte Änderungen';
      }
      if (el.closest('#settings-form') && /^invoice\.(prefix|offerPrefix|orderPrefix|digits|deviceCode|yearInNumber)$/.test(el.name)) V.updateNumberPreviews();
      if (el.closest('#settings-form') && (el.matches('[data-design]') || el.name === 'tax.vatMode')) V.updateDesignPreview();
    });

    document.addEventListener('focusout', (e) => {
      const el = e.target;
      if (!el.closest || !el.closest('#editor') || el.dataset.item === undefined) return;
      const it = state.edit && state.edit.items[Number(el.dataset.item)];
      if (!it) return;
      if (el.dataset.key === 'quantity' && it.quantity !== '') el.value = RA.money.fmtQty(RA.money.parseCanonical(it.quantity, 4));
      if (el.dataset.key === 'price' && it.price !== '') el.value = RA.money.fmtPrice(RA.money.parseCanonical(it.price, 4));
    });

    document.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn || btn.closest('.modal-actions')) return;
      e.preventDefault();
      try {
        await V.handleAction(btn.dataset.action, btn);
      } catch (err) {
        console.error(err);
        UI.toast('Fehler: ' + (err && err.message ? err.message : err), 'error');
      }
    });

    window.addEventListener('resize', () => V.fitPapers());
    window.addEventListener('pagehide', () => { if (state.saveTimer) V.flushSave(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && state.saveTimer) V.flushSave(); });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) UI.toast('Eine neue Version ist bereit – bitte die App neu starten.', 'info', 8000);
        });
      });
    }).catch(() => { /* Offline-Unterstützung optional */ });
  }

  async function start() {
    try {
      await K.load();
    } catch (e) {
      $('#view').innerHTML = String(html`<p class="notice error">Der lokale Speicher konnte nicht geöffnet werden: ${e.message}</p>`);
      return;
    }
    if (state.db.kind === 'memory') UI.toast('Achtung: Dieser Browser erlaubt keine dauerhafte Speicherung. Daten gehen beim Schließen verloren.', 'error', 10000);
    else if (state.db.kind === 'localstorage' && state.db.usage && state.db.usage() > 3.5 * 1024 * 1024) UI.toast('Der Browser-Speicher ist fast voll. Bitte eine Datensicherung erstellen – Details unter „Daten“.', 'error', 10000);
    bindEvents();
    await render();
    registerServiceWorker();
    window.addEventListener('error', (e) => UI.toast('Unerwarteter Fehler: ' + e.message, 'error'));
    window.addEventListener('unhandledrejection', (e) => UI.toast('Unerwarteter Fehler: ' + (e.reason && e.reason.message ? e.reason.message : e.reason), 'error'));
  }

  RA.app = { start, render, go, rerenderKeepScroll, parseHash, state };
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', start);
})(globalThis.RA = globalThis.RA || {});
