'use strict';
/* Allgemeine UI-Bausteine: Dialoge, Hinweise, Datei-Ausgabe, Nachladen der PDF-Bibliotheken. */
(function (RA) {
  const { html, raw } = RA.util;
  const $ = (sel, root = document) => root.querySelector(sel);

  function toast(message, kind = 'info', timeout = 3800) {
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, timeout);
  }

  /**
   * Modaler Dialog. actions: [{ label, value, kind: 'primary'|'danger'|'' }]
   * Rückgabe: Promise mit dem value der gewählten Aktion (null bei Abbruch).
   * onOpen(dialogEl) erlaubt eigenes Verhalten (z. B. Buttons im Inhalt).
   */
  function modal({ title, body, actions = [{ label: 'OK', value: true, kind: 'primary' }], onOpen, wide }) {
    return new Promise((resolve) => {
      const root = $('#modal-root');
      const prev = document.activeElement;
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop';
      wrap.innerHTML = String(html`<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">${title}</h2>
        <div class="modal-body">${body}</div>
        <div class="modal-actions">${actions.map((a, i) => html`<button type="button" class="btn ${a.kind || ''}" data-i="${i}">${a.label}</button>`)}</div>
      </div>`);
      const close = (value) => {
        wrap.remove();
        document.removeEventListener('keydown', onKey);
        if (prev && prev.focus) prev.focus();
        resolve(value);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(null); };
      wrap.addEventListener('click', (e) => {
        if (e.target === wrap) { close(null); return; }
        const b = e.target.closest('.modal-actions button');
        if (b) {
          const a = actions[Number(b.dataset.i)];
          if (a.validate && !a.validate(wrap)) return;
          close(typeof a.value === 'function' ? a.value(wrap) : a.value);
        }
      });
      document.addEventListener('keydown', onKey);
      root.appendChild(wrap);
      const focusEl = wrap.querySelector('input, select, textarea') || wrap.querySelector('.modal-actions .primary') || wrap.querySelector('.modal-actions button');
      if (focusEl) focusEl.focus();
      if (onOpen) onOpen(wrap, close);
    });
  }

  const confirm = (title, body, okLabel = 'OK', danger = false) => modal({
    title, body,
    actions: [{ label: 'Abbrechen', value: false }, { label: okLabel, value: true, kind: danger ? 'danger' : 'primary' }],
  }).then((v) => v === true);

  let busyCount = 0;
  async function busy(message, fn) {
    const el = $('#busy');
    busyCount++;
    if (el) { el.querySelector('span').textContent = message; el.hidden = false; }
    try { return await fn(); } finally {
      busyCount--;
      if (el && busyCount === 0) el.hidden = true;
    }
  }

  const isTouch = () => (globalThis.matchMedia && matchMedia('(pointer: coarse)').matches) || /iPhone|iPad|iPod/.test(navigator.userAgent);
  const isStandalone = () => navigator.standalone === true || (globalThis.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function download(bytes, name, mime) {
    const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function canShareFile(file) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (e) { return false; }
  }

  /** Zeigt nach dem Erzeugen einer Datei die passenden Optionen (Teilen benötigt einen frischen Klick). */
  function fileSheet({ bytes, name, mime, title, text }) {
    const file = new File([bytes], name, { type: mime });
    const share = canShareFile(file);
    const actions = [];
    if (share) actions.push({ label: 'Teilen / Sichern …', value: 'share', kind: 'primary' });
    actions.push({ label: 'Herunterladen', value: 'download', kind: share ? '' : 'primary' });
    if (mime === 'application/pdf' && !(isIOS() && isStandalone())) actions.push({ label: 'Öffnen', value: 'open' });
    actions.push({ label: 'Schließen', value: null });
    return modal({
      title: title || 'Datei bereit',
      body: html`<p><strong>${name}</strong> (${Math.max(1, Math.round(bytes.length / 1024))} KB)</p>${text ? html`<p class="muted">${text}</p>` : ''}`,
      actions: actions.map((a) => Object.assign({}, a, {
        value: () => {
          if (a.value === 'share') {
            navigator.share({ files: [file], title: name }).catch((e) => { if (e && e.name !== 'AbortError') download(bytes, name, mime); });
          } else if (a.value === 'download') download(bytes, name, mime);
          else if (a.value === 'open') {
            const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
            window.open(url, '_blank', 'noopener');
            setTimeout(() => URL.revokeObjectURL(url), 120000);
          }
          return a.value;
        },
      })),
    });
  }

  const loaded = {};
  function loadScript(src) {
    if (!loaded[src]) {
      loaded[src] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => { delete loaded[src]; reject(new Error('Konnte ' + src + ' nicht laden (offline?)')); };
        document.head.appendChild(s);
      });
    }
    return loaded[src];
  }

  /** PDF-Bibliotheken erst bei Bedarf laden (schnellerer App-Start). */
  function loadPdfLibs() {
    // Einzeldatei-Version: alles ist bereits eingebettet
    if (globalThis.PDFLib && globalThis.fontkit && RA.assets && RA.pdf && RA.labels) return Promise.resolve();
    return Promise.all(['vendor/pdf-lib.min.js', 'vendor/fontkit.umd.min.js', 'js/assets.js', 'js/pdf.js', 'js/labels.js'].map(loadScript));
  }

  /** Bilddatei -> JPEG-Data-URL ohne Transparenz (PDF/A-tauglich), max. 900 × 450 px. */
  function imageToJpeg(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) { reject(new Error('Bitte eine Bilddatei wählen.')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 900 / img.width, 450 / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Das Bild konnte nicht gelesen werden.')); };
      img.src = url;
    });
  }

  function readFile(file, as = 'text') {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(as === 'text' ? r.result : new Uint8Array(r.result));
      r.onerror = () => reject(r.error);
      if (as === 'text') r.readAsText(file); else r.readAsArrayBuffer(file);
    });
  }

  /** Öffnet einen Dateiauswahl-Dialog und liefert die gewählte Datei. */
  function pickFile(accept) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.className = 'visually-hidden';
      input.addEventListener('change', () => { resolve(input.files && input.files[0] ? input.files[0] : null); input.remove(); });
      document.body.appendChild(input);
      input.click();
    });
  }

  RA.ui = { $, toast, modal, confirm, busy, isTouch, isStandalone, isIOS, download, fileSheet, loadScript, loadPdfLibs, imageToJpeg, readFile, pickFile, raw };
})(globalThis.RA = globalThis.RA || {});
