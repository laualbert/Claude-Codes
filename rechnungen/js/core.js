'use strict';
/*
 * Kern der App: Zustand, Belegarten (Angebot, Auftragsbestätigung, Rechnung), Nummernkreise,
 * Festschreiben, Umwandeln, Artikel- und Kundenstamm, Datensicherung, E-Mail-Texte.
 */
(function (RA) {
  const U = RA.util;
  const M = RA.money;
  const L = RA.legal;
  const C = RA.calc;
  const X = RA.xml;
  const UI = RA.ui;

  const APP_VERSION = '1.2.1';
  const BACKUP_FORMAT = 2;

  const DOC_TYPES = {
    offer: { key: 'offer', slug: 'angebot', label: 'Angebot', plural: 'Angebote', defaultPrefix: 'AN', create: 'Neues Angebot', finalize: 'Angebot erstellen' },
    order: { key: 'order', slug: 'auftrag', label: 'Auftragsbestätigung', short: 'Auftrag', plural: 'Aufträge', defaultPrefix: 'AB', create: 'Neuer Auftrag', finalize: 'Auftrag bestätigen' },
    invoice: { key: 'invoice', slug: 'rechnung', label: 'Rechnung', plural: 'Rechnungen', defaultPrefix: 'RE', create: 'Neue Rechnung', finalize: 'Festschreiben' },
  };
  const typeBySlug = (slug) => Object.values(DOC_TYPES).find((t) => t.slug === slug) || null;
  const typeOf = (d) => (d && d.docType) || 'invoice';

  const state = { db: null, settings: null, customers: [], docs: [], articles: [], log: [], meta: {}, edit: null, saveTimer: null, view: '' };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const today = () => U.todayISO();
  const nowIso = () => new Date().toISOString();
  const customerById = (id) => state.customers.find((c) => c.id === id) || null;
  const docById = (id) => state.docs.find((d) => d.id === id) || null;
  const articleById = (id) => state.articles.find((a) => a.id === id) || null;
  const docsOfType = (t) => state.docs.filter((d) => typeOf(d) === t);
  const LOGO_RE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
  /** Logos festgeschriebener Belege liegen einmalig unter „logo:<SHA-256>“ im Meta-Speicher. */
  const LOGO_REF_RE = /^logo:[0-9a-f]{64}$/;
  const validMeta = (m) => !/^logo:/.test(m.id) || (LOGO_REF_RE.test(m.id) && typeof m.value === 'string' && LOGO_RE.test(m.value));

  /* ------------------------------------------------------------------ Standardwerte */
  function defaultSettings() {
    return {
      id: 'main',
      company: {
        name: '', owner: '', legalForm: 'kleingewerbe', street: '', zip: '', city: '', country: 'DE', phone: '', email: '', web: '', contactName: '',
        taxNumber: '', vatId: '', registerCourt: '', registerNumber: '', managingDirectors: '',
        bankName: '', iban: '', bic: '', accountHolder: '', logo: '',
      },
      // Standard: Kleingewerbe ohne Mehrwertsteuer (Kleinunternehmerregelung § 19 UStG) – in den Einstellungen umstellbar
      tax: { kleinunternehmer: true, prevYearRevenue: '' },
      invoice: {
        prefix: 'RE', offerPrefix: 'AN', orderPrefix: 'AB', yearInNumber: true, digits: 4, deviceCode: '',
        paymentDays: 14, paymentMeans: 'transfer', defaultUnit: 'H87', defaultRate: '19',
        introText: 'Sehr geehrte Damen und Herren,\n\nvielen Dank für Ihren Auftrag. Folgende Leistungen stelle ich Ihnen in Rechnung:',
        closingText: 'Mit freundlichen Grüßen',
        accent: '#1f4e79', giroCode: true,
      },
      offer: {
        validDays: 30,
        introText: 'Sehr geehrte Damen und Herren,\n\nvielen Dank für Ihre Anfrage. Gerne biete ich Ihnen Folgendes an:',
        closingText: 'Ich freue mich auf Ihren Auftrag.\n\nMit freundlichen Grüßen',
      },
      order: {
        leadDays: 14,
        introText: 'Sehr geehrte Damen und Herren,\n\nvielen Dank für Ihren Auftrag, den ich hiermit wie folgt bestätige:',
        closingText: 'Mit freundlichen Grüßen',
      },
      mail: {
        offerSubject: 'Angebot {nummer} – {firma}',
        offerBody: 'Guten Tag,\n\nanbei erhalten Sie das Angebot {nummer} vom {datum} über {betrag}. Das Angebot ist gültig bis {gueltig}.\n\nBei Fragen melden Sie sich gerne.\n\nMit freundlichen Grüßen\n{firma}',
        orderSubject: 'Auftragsbestätigung {nummer} – {firma}',
        orderBody: 'Guten Tag,\n\nvielen Dank für Ihren Auftrag. Anbei erhalten Sie die Auftragsbestätigung {nummer} vom {datum}. Voraussichtliche Fertigstellung: {termin}.\n\nMit freundlichen Grüßen\n{firma}',
        invoiceSubject: 'Rechnung {nummer} – {firma}',
        invoiceBody: 'Guten Tag,\n\nanbei erhalten Sie die Rechnung {nummer} vom {datum} über {betrag}, zahlbar bis {faellig}.\n\nDie PDF-Datei enthält eine E-Rechnung (ZUGFeRD). Bitte leiten Sie sie unverändert an Ihre Buchhaltung weiter.\n\nMit freundlichen Grüßen\n{firma}',
      },
      labels: { format: 'a4_70x37', qr: true, perPiece: false },
      design: { accent: '#1f4e79', font: 'sans', logoPos: 'right', logoSize: 'M', showName: true, appColor: true },
      createdAt: nowIso(),
    };
  }

  function mergeDefaults(s) {
    const d = defaultSettings();
    if (!s || typeof s !== 'object') return d;
    const m = Object.assign({}, d, s);
    for (const k of ['company', 'tax', 'invoice', 'offer', 'order', 'mail', 'labels', 'design']) m[k] = Object.assign({}, d[k], s[k] || {});
    if (!s.design && s.invoice && s.invoice.accent) m.design.accent = s.invoice.accent;
    if (m.company.logo && !LOGO_RE.test(m.company.logo)) m.company.logo = '';
    if (m.company.legalForm === 'einzel' || !L.LEGAL_FORMS[m.company.legalForm]) m.company.legalForm = 'kleingewerbe';
    m.design = sanitizeDesign(m.design);
    m.id = 'main';
    return m;
  }

  /** Corporate Design: nur bekannte Werte zulassen. */
  function sanitizeDesign(x) {
    const d = defaultSettings().design;
    const o = Object.assign({}, d, x || {});
    if (!/^#[0-9a-f]{6}$/i.test(o.accent || '')) o.accent = d.accent;
    if (!['sans', 'serif'].includes(o.font)) o.font = d.font;
    if (!['right', 'left', 'center'].includes(o.logoPos)) o.logoPos = d.logoPos;
    if (!['S', 'M', 'L'].includes(o.logoSize)) o.logoSize = d.logoSize;
    o.showName = o.showName !== false;
    o.appColor = o.appColor !== false;
    return { accent: o.accent, font: o.font, logoPos: o.logoPos, logoSize: o.logoSize, showName: o.showName, appColor: o.appColor };
  }

  /* ------------------------------------------------------------------ Speicher */
  async function load() {
    state.db = await RA.store.open();
    const get = (s) => state.db.getAll(s);
    const [settings, customers, docs, articles, log, meta] = await Promise.all(['settings', 'customers', 'docs', 'articles', 'log', 'meta'].map(get));
    state.settings = mergeDefaults(settings.find((s) => s.id === 'main'));
    state.customers = customers;
    state.docs = docs.map((d) => Object.assign({ docType: 'invoice' }, d));
    state.articles = articles;
    state.log = log.sort((a, b) => (a.ts < b.ts ? 1 : -1));
    state.meta = Object.fromEntries(meta.map((m) => [m.id, m.value]));
  }

  const saveDoc = (d) => state.db.put('docs', d);
  const saveCustomer = (c) => state.db.put('customers', c);
  const saveArticle = (a) => state.db.put('articles', a);
  const saveSettings = () => state.db.put('settings', state.settings);

  async function setMeta(id, value) {
    state.meta[id] = value;
    await state.db.put('meta', { id, value });
  }

  async function log(action, doc, text) {
    const entry = { id: U.uid(), ts: nowIso(), action, invoiceId: doc ? doc.id : null, number: doc ? doc.number : null, text };
    state.log.unshift(entry);
    await state.db.put('log', entry);
  }

  async function requestPersistence() {
    try {
      if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch (e) { /* optional */ }
  }

  /* ------------------------------------------------------------------ Nummernkreise */
  function counterKey(type, year) {
    const s = state.settings.invoice;
    const y = s.yearInNumber ? year : 'all';
    const dev = (s.deviceCode || '').trim().toUpperCase();
    return (type === 'invoice' ? 'counter:' : `counter-${type}:`) + y + ':' + dev;
  }

  function prefixFor(type) {
    const s = state.settings.invoice;
    if (type === 'invoice') return String(s.prefix || '').trim();
    return String((type === 'offer' ? s.offerPrefix : s.orderPrefix) || DOC_TYPES[type].defaultPrefix).trim();
  }

  function formatNumber(type, n, year) {
    const s = state.settings.invoice;
    const digits = Math.min(Math.max(Number(s.digits) || 4, 1), 8);
    return [prefixFor(type), s.yearInNumber ? year : '', (s.deviceCode || '').trim().toUpperCase(), String(n).padStart(digits, '0')]
      .filter(Boolean).join('-');
  }

  function nextNumberPreview(type = 'invoice', date) {
    const year = (date || today()).slice(0, 4);
    let n = (state.meta[counterKey(type, year)] || 0) + 1;
    let num = formatNumber(type, n, year);
    while (docsOfType(type).some((d) => d.number === num)) num = formatNumber(type, ++n, year);
    return num;
  }

  async function assignNumber(doc) {
    const type = typeOf(doc);
    const year = doc.date.slice(0, 4);
    const key = counterKey(type, year);
    let n = (state.meta[key] || 0) + 1;
    let num = formatNumber(type, n, year);
    while (docsOfType(type).some((d) => d.number === num)) num = formatNumber(type, ++n, year);
    await setMeta(key, n);
    return num;
  }

  async function nextStammNumber(kind) {
    const conf = kind === 'article' ? { meta: 'articleCounter', prefix: 'A-', list: state.articles } : { meta: 'customerCounter', prefix: 'K-', list: state.customers };
    let n = (state.meta[conf.meta] || 0) + 1;
    const fmt = (k) => conf.prefix + String(k).padStart(4, '0');
    while (conf.list.some((x) => x.number === fmt(n))) n++;
    await setMeta(conf.meta, n);
    return fmt(n);
  }

  /* ------------------------------------------------------------------ Belege */
  function newItem(extra) {
    const s = state.settings.invoice;
    return Object.assign({ id: U.uid(), articleId: '', articleNo: '', name: '', details: '', quantity: '1', unit: s.defaultUnit || 'H87', price: '', taxRate: String(s.defaultRate || '19') }, extra || {});
  }

  function itemFromArticle(a, quantity = '1') {
    return newItem({ articleId: a.id, articleNo: a.number || '', name: a.name, details: a.details || '', unit: a.unit || 'H87', price: a.price || '', taxRate: String(a.taxRate || '19'), quantity });
  }

  function newDraft(type = 'invoice', base) {
    const s = state.settings;
    const d = today();
    const texts = type === 'offer' ? s.offer : type === 'order' ? s.order : s.invoice;
    const doc = {
      id: U.uid(), docType: type, status: 'draft', number: null, customerId: '',
      date: d, serviceMode: 'date', serviceDate: type === 'invoice' ? d : '', serviceStart: '', serviceEnd: '',
      validUntil: type === 'offer' ? U.addDays(d, Number(s.offer.validDays) || 30) : '',
      deadline: type === 'order' ? U.addDays(d, Number(s.order.leadDays) || 14) : '',
      taxMode: s.tax.kleinunternehmer ? 'kleinunternehmer' : 'standard', exemptReason: '', propertyRelated: false,
      items: [newItem()], introText: texts.introText, closingText: texts.closingText, notes: '', internalNote: '',
      orderRef: '', buyerReference: '', paymentMeans: s.invoice.paymentMeans || 'transfer', paymentNote: '',
      paymentDays: String(s.invoice.paymentDays === undefined ? 14 : s.invoice.paymentDays), skontoPercent: '', skontoDays: '',
      source: null, production: {}, createdAt: nowIso(), updatedAt: nowIso(),
    };
    if (type === 'invoice') doc.kind = 'invoice';
    return Object.assign(doc, base || {});
  }

  /** Neuer Entwurf aus einem bestehenden Beleg (Angebot → Auftrag/Rechnung, Auftrag → Rechnung, Kopie). */
  function deriveDraft(src, type, asCopy) {
    const s = state.settings;
    const texts = type === 'offer' ? s.offer : type === 'order' ? s.order : s.invoice;
    const sameType = typeOf(src) === type;
    const d = newDraft(type, {
      customerId: customerById(src.customerId) ? src.customerId : '',
      taxMode: src.taxMode, exemptReason: src.exemptReason, propertyRelated: !!src.propertyRelated,
      items: clone(src.items || []).map((x) => Object.assign(x, { id: U.uid() })),
      introText: sameType && src.kind !== 'cancellation' ? src.introText : texts.introText,
      closingText: sameType ? src.closingText : texts.closingText,
      notes: src.notes || '', internalNote: src.internalNote || '', orderRef: src.orderRef || '', buyerReference: src.buyerReference || '',
      paymentMeans: src.paymentMeans, paymentNote: src.paymentNote,
      paymentDays: src.kind === 'cancellation' ? String(s.invoice.paymentDays) : src.paymentDays,
      skontoPercent: type === 'invoice' ? src.skontoPercent || '' : '', skontoDays: type === 'invoice' ? src.skontoDays || '' : '',
      serviceMode: src.serviceMode || 'date', serviceStart: src.serviceStart || '', serviceEnd: src.serviceEnd || '',
    });
    if (type === 'invoice') {
      // Leistungsdatum: tatsächliche Lieferung (falls erfasst) bzw. heute
      if (d.serviceMode !== 'period') d.serviceDate = (src.deliveredAt && U.isISODate(src.deliveredAt)) ? src.deliveredAt : (src.serviceDate || today());
    } else if (src.serviceDate) d.serviceDate = src.serviceDate;
    if (!asCopy && src.number && !sameType) d.source = { type: typeOf(src), id: src.id, number: src.number, date: src.date };
    if (asCopy && sameType && src.source) d.source = null;
    return d;
  }

  /** Unveränderlicher Inhalt eines festgeschriebenen Belegs (Grundlage der Prüfsumme). */
  function contentOf(d) {
    const keys = ['id', 'docType', 'kind', 'number', 'date', 'serviceMode', 'serviceDate', 'serviceStart', 'serviceEnd', 'validUntil', 'deadline',
      'taxMode', 'exemptReason', 'items', 'introText', 'closingText', 'notes', 'orderRef', 'buyerReference', 'paymentMeans', 'paymentNote',
      'paymentDays', 'skontoPercent', 'skontoDays', 'propertyRelated', 'source', 'cancels', 'seller', 'buyer', 'layout', 'totals', 'finalizedAt'];
    const o = {};
    for (const k of keys) if (d[k] !== undefined && !(k === 'docType' && d[k] === 'invoice')) o[k] = d[k];
    return o;
  }

  function docFor(d) {
    const seller = d.seller || state.settings.company;
    const buyer = d.buyer || customerById(d.customerId) || {};
    return { inv: d, seller, buyer, totals: C.computeInvoice(d) };
  }

  /** Gestaltung eines Belegs: festgeschriebene Belege behalten ihr Design, Entwürfe nutzen das aktuelle. */
  function layoutFor(d) {
    const s = state.settings;
    if (d.layout) {
      const lay = Object.assign({}, s.design, { accent: '#1f4e79', font: 'sans', logoPos: 'right', logoSize: 'M', showName: true }, d.layout);
      if (!lay.logo && lay.logoRef) lay.logo = LOGO_RE.test(state.meta[lay.logoRef] || '') ? state.meta[lay.logoRef] : '';
      return lay;
    }
    return Object.assign({}, s.design, { logo: s.company.logo, giroCode: s.invoice.giroCode !== false });
  }

  function validationFor(d) {
    const customer = d.buyer || customerById(d.customerId);
    const totals = C.computeInvoice(d);
    const ctx = { settings: state.settings, customer, totals };
    if (typeOf(d) !== 'invoice') return L.validateQuote(d, ctx);
    const v = L.validateInvoice(d, ctx);
    if (customer && customer.type === 'b2g' && d.status === 'draft') {
      for (const e of L.validateForXRechnung(d, { settings: state.settings, customer })) v.warnings.push(e);
    }
    return v;
  }

  async function finalize(d, buyerSnapshot) {
    const company = clone(state.settings.company);
    delete company.logo;
    d.seller = company;
    d.buyer = buyerSnapshot ? clone(buyerSnapshot) : clone(customerById(d.customerId));
    const des = state.settings.design;
    // Das Logo wird nur einmal gespeichert (inhaltsadressiert); der Beleg verweist per SHA-256 darauf.
    // So bleibt der Beleg unveränderbar (Prüfsumme deckt den Verweis ab), ohne das Bild in jedem Beleg zu kopieren.
    const logo = state.settings.company.logo || '';
    const logoRef = logo ? 'logo:' + (await U.sha256Hex(logo)) : '';
    if (logoRef && state.meta[logoRef] !== logo) await setMeta(logoRef, logo);
    d.layout = { accent: des.accent, font: des.font, logoPos: des.logoPos, logoSize: des.logoSize, showName: des.showName, logoRef, giroCode: state.settings.invoice.giroCode !== false };
    d.number = await assignNumber(d);
    const t = C.computeInvoice(d);
    d.totals = { net: String(t.net), tax: String(t.tax), gross: String(t.gross), dueDate: typeOf(d) === 'invoice' && d.kind !== 'cancellation' ? t.dueDate : '' };
    d.status = 'final';
    d.finalizedAt = nowIso();
    d.updatedAt = d.finalizedAt;
    if (typeOf(d) === 'order') d.production = d.production || {};
    d.hash = await U.sha256Hex(U.canonicalJSON(contentOf(d)));
    await saveDoc(d);
    const label = d.kind === 'cancellation' ? 'Stornorechnung' : DOC_TYPES[typeOf(d)].label;
    await log('finalize', d, `${label} ${d.number} festgeschrieben, Betrag ${M.fmtMoney(t.gross)}`);
    // Verknüpfung mit dem Ausgangsbeleg
    if (d.source && d.source.id) {
      const src = docById(d.source.id);
      if (src) {
        src.derived = (src.derived || []).concat([{ type: typeOf(d), id: d.id, number: d.number }]);
        if (typeOf(src) === 'offer' && src.status === 'final') { src.status = 'accepted'; src.acceptedAt = today(); }
        if (typeOf(src) === 'order' && typeOf(d) === 'invoice') src.invoicedAt = today();
        src.updatedAt = nowIso();
        await saveDoc(src);
        await log('link', src, `${DOC_TYPES[typeOf(src)].label} ${src.number} → ${label} ${d.number}`);
      }
    }
    requestPersistence();
    return d;
  }

  async function verifyIntegrity(d) {
    if (!d.hash) return null;
    if ((await U.sha256Hex(U.canonicalJSON(contentOf(d)))) !== d.hash) return false;
    const ref = d.layout && d.layout.logoRef;
    if (ref && state.meta[ref] && 'logo:' + (await U.sha256Hex(state.meta[ref])) !== ref) return false;
    return true;
  }

  /** Status für Listen und Badges. */
  function docStatus(d, t = today()) {
    if (d.status === 'draft') return { key: 'draft', label: 'Entwurf' };
    const type = typeOf(d);
    if (type === 'invoice') return C.displayStatus(d, t);
    if (d.status === 'cancelled') return { key: 'cancelled', label: 'Storniert' };
    if (type === 'offer') {
      if (d.status === 'accepted') return { key: 'paid', label: 'Angenommen' };
      if (d.status === 'rejected') return { key: 'cancelled', label: 'Abgelehnt' };
      if (d.validUntil && t > d.validUntil) return { key: 'overdue', label: 'Abgelaufen' };
      return { key: 'open', label: 'Offen' };
    }
    if (d.invoicedAt) return { key: 'paid', label: 'Abgerechnet' };
    if (d.deliveredAt) return { key: 'paid', label: 'Geliefert' };
    const p = prodProgress(d);
    if (p.total && p.done === p.total) return { key: 'paid', label: 'Fertig' };
    if (d.deadline && t > d.deadline) return { key: 'overdue', label: 'Überfällig' };
    if (p.done || p.wip) return { key: 'open', label: 'In Arbeit' };
    return { key: 'open', label: 'Bestätigt' };
  }

  function prodProgress(d) {
    const prod = d.production || {};
    const items = d.items || [];
    const st = items.map((it) => prod[it.id] || 'open');
    return { total: items.length, done: st.filter((s) => s === 'done').length, wip: st.filter((s) => s === 'wip').length };
  }

  /* ------------------------------------------------------------------ PDF / XML */
  async function buildPdf(d, draft) {
    await UI.loadPdfLibs();
    const doc = docFor(d);
    const lay = layoutFor(d);
    const xml = draft || typeOf(d) !== 'invoice' ? null : X.buildCII(doc, 'zugferd');
    return RA.pdf.build(doc, {
      draft, xml, accent: lay.accent, logo: lay.logo, giroCode: lay.giroCode, font: lay.font, logoPos: lay.logoPos, logoSize: lay.logoSize, showName: lay.showName,
      date: d.finalizedAt || nowIso(), documentId: d.hash ? d.hash.slice(0, 32) : undefined,
    });
  }

  const pdfName = (d) => `${({ offer: 'Angebot', order: 'Auftragsbestaetigung', invoice: 'Rechnung' })[typeOf(d)]}_${U.safeFileName(d.number || 'Entwurf')}.pdf`;

  /* ------------------------------------------------------------------ E-Mail */
  function fillTemplate(tpl, vars) {
    return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== '' ? vars[k] : m === '{termin}' || m === '{gueltig}' ? 'nach Absprache' : ''));
  }

  function mailTexts(d) {
    const type = typeOf(d);
    const doc = docFor(d);
    const mail = state.settings.mail;
    const vars = {
      nummer: d.number || '', datum: U.fmtDate(d.date), kunde: doc.buyer.contact || doc.buyer.name || '', firma: doc.seller.name || '',
      betrag: M.fmtMoney(doc.totals.gross), gueltig: U.fmtDate(d.validUntil), termin: U.fmtDate(d.deadline), faellig: U.fmtDate(doc.totals.dueDate),
    };
    const key = type === 'invoice' && d.kind === 'cancellation' ? 'invoice' : type;
    return { to: (doc.buyer.email || '').trim(), subject: fillTemplate(mail[key + 'Subject'], vars), body: fillTemplate(mail[key + 'Body'], vars) };
  }

  /* ------------------------------------------------------------------ Datensicherung */
  function backupData() {
    return {
      app: 'rechnungen-app', format: BACKUP_FORMAT, version: APP_VERSION, exportedAt: nowIso(),
      settings: state.settings, customers: state.customers, docs: state.docs, articles: state.articles, log: state.log,
      meta: Object.entries(state.meta).map(([id, value]) => ({ id, value })),
    };
  }

  function validBackup(d) {
    return d && d.app === 'rechnungen-app' && Array.isArray(d.docs || d.invoices) && Array.isArray(d.customers) && typeof d.settings === 'object';
  }

  const sanitizeRecord = (o) => (o && typeof o === 'object' && typeof o.id === 'string' && o.id.length < 100 ? o : null);
  const sanitizeDoc = (o) => {
    if (!sanitizeRecord(o)) return null;
    if (!o.docType) o.docType = 'invoice';
    if (!['invoice', 'offer', 'order'].includes(o.docType)) return null;
    if (!Array.isArray(o.items)) o.items = [];
    o.items = o.items.filter((it) => it && typeof it === 'object');
    if (o.layout && typeof o.layout !== 'object') delete o.layout;
    if (o.layout && o.layout.logo && !LOGO_RE.test(o.layout.logo)) o.layout.logo = '';
    if (o.layout && o.layout.logoRef && !LOGO_REF_RE.test(o.layout.logoRef)) o.layout.logoRef = '';
    if (o.production && typeof o.production !== 'object') o.production = {};
    return o;
  };

  async function applyBackup(data, choice) {
    const report = { added: 0, updated: 0, conflicts: [] };
    const customers = data.customers.map(sanitizeRecord).filter(Boolean);
    const docs = (data.docs || data.invoices || []).map(sanitizeDoc).filter(Boolean);
    const articles = (data.articles || []).map(sanitizeRecord).filter(Boolean);
    const logs = (data.log || []).map(sanitizeRecord).filter(Boolean);
    const meta = (data.meta || []).map(sanitizeRecord).filter(Boolean).filter(validMeta);
    if (choice.mode === 'replace') {
      for (const s of RA.store.STORES) await state.db.clear(s);
      state.settings = mergeDefaults(data.settings);
      await saveSettings();
      await state.db.putMany('customers', customers);
      await state.db.putMany('docs', docs);
      await state.db.putMany('articles', articles);
      await state.db.putMany('log', logs);
      await state.db.putMany('meta', meta);
      await load();
      report.added = customers.length + docs.length + articles.length;
      return report;
    }
    if (choice.settings) { state.settings = mergeDefaults(data.settings); await saveSettings(); }
    const mergeStamm = async (list, items, save) => {
      for (const c of items) {
        const local = list.find((x) => x.id === c.id);
        if (!local) { list.push(c); await save(c); report.added++; } else if ((c.updatedAt || '') > (local.updatedAt || '')) { Object.assign(local, c); await save(local); report.updated++; }
      }
    };
    await mergeStamm(state.customers, customers, saveCustomer);
    await mergeStamm(state.articles, articles, saveArticle);
    const rank = { final: 0, accepted: 1, rejected: 1, paid: 1, cancelled: 2 };
    for (const d of docs) {
      const local = docById(d.id);
      if (!local) {
        if (d.status !== 'draft' && docsOfType(d.docType).some((x) => x.number === d.number)) { report.conflicts.push(`${DOC_TYPES[d.docType].label} ${d.number} existiert bereits mit anderem Inhalt – nicht übernommen.`); continue; }
        state.docs.push(d); await saveDoc(d); report.added++;
      } else if (local.status === 'draft' && d.status !== 'draft') {
        Object.assign(local, d); await saveDoc(local); report.updated++;
      } else if (local.status !== 'draft' && d.status !== 'draft') {
        if (local.hash !== d.hash) { report.conflicts.push(`${DOC_TYPES[local.docType].label} ${local.number}: abweichender Inhalt in der Sicherung.`); continue; }
        // Veränderliche Angaben (Status, Zahlung, Produktion, Verknüpfungen) übernehmen, wenn neuer
        if ((rank[d.status] || 0) > (rank[local.status] || 0) || (d.updatedAt || '') > (local.updatedAt || '')) {
          for (const k of ['status', 'paidAt', 'cancelledBy', 'derived', 'acceptedAt', 'rejectedAt', 'deliveredAt', 'invoicedAt', 'sentAt', 'production', 'internalNote', 'updatedAt']) {
            if (d[k] !== undefined) local[k] = d[k];
          }
          await saveDoc(local); report.updated++;
        }
      } else if (local.status === 'draft' && d.status === 'draft' && (d.updatedAt || '') > (local.updatedAt || '')) {
        Object.assign(local, d); await saveDoc(local); report.updated++;
      }
    }
    const known = new Set(state.log.map((l) => l.id));
    const newLogs = logs.filter((l) => !known.has(l.id));
    if (newLogs.length) { await state.db.putMany('log', newLogs); state.log.push(...newLogs); state.log.sort((a, b) => (a.ts < b.ts ? 1 : -1)); }
    for (const m of meta) {
      if (/^counter/.test(m.id) || /Counter$/.test(m.id)) {
        if ((Number(m.value) || 0) > (state.meta[m.id] || 0)) await setMeta(m.id, Number(m.value));
      } else if (LOGO_REF_RE.test(m.id) && !state.meta[m.id]) await setMeta(m.id, m.value);
    }
    return report;
  }

  RA.core = {
    APP_VERSION, DOC_TYPES, typeBySlug, typeOf, state, clone, today, nowIso, customerById, docById, articleById, docsOfType, LOGO_RE,
    defaultSettings, mergeDefaults, sanitizeDesign, load, saveDoc, saveCustomer, saveArticle, saveSettings, setMeta, log, requestPersistence,
    counterKey, prefixFor, formatNumber, nextNumberPreview, assignNumber, nextStammNumber,
    newItem, itemFromArticle, newDraft, deriveDraft, contentOf, docFor, layoutFor, validationFor, finalize, verifyIntegrity,
    docStatus, prodProgress, buildPdf, pdfName, fillTemplate, mailTexts, backupData, validBackup, applyBackup,
  };
})(globalThis.RA = globalThis.RA || {});
