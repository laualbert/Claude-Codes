'use strict';
/* Etiketten für die Fertigung (je Position oder je Stück) als druckfertiges PDF. */
(function (RA) {
  const MM = 72 / 25.4;

  /* Maße in mm. x0/y0 = Rand links/oben des ersten Etiketts, gapX/gapY = Abstand zwischen Etiketten. */
  const FORMATS = {
    a4_70x37: { label: 'A4-Bogen 70 × 37 mm, 24 Stück (z. B. Avery Zweckform 3474)', page: [210, 297], w: 70, h: 37, cols: 3, rows: 8, x0: 0, y0: 0.5, gapX: 0, gapY: 0 },
    a4_105x42: { label: 'A4-Bogen 105 × 42,3 mm, 14 Stück (z. B. Avery Zweckform 3653)', page: [210, 297], w: 105, h: 42.3, cols: 2, rows: 7, x0: 0, y0: 0.45, gapX: 0, gapY: 0 },
    a4_63x38: { label: 'A4-Bogen 63,5 × 38,1 mm, 21 Stück (z. B. Avery L7160)', page: [210, 297], w: 63.5, h: 38.1, cols: 3, rows: 7, x0: 7.25, y0: 15.15, gapX: 2.5, gapY: 0 },
    roll_62x29: { label: 'Etikettendrucker 62 × 29 mm (z. B. Brother DK-11209)', single: true, w: 62, h: 29 },
    roll_102x51: { label: 'Etikettendrucker 102 × 51 mm (4 × 2 Zoll, z. B. Zebra/Dymo)', single: true, w: 102, h: 51 },
  };

  /**
   * entries: [{ head, customer, name, details, qty, deadline, qr }]
   * opts: { format, start (1-basiert, nur Bögen), qr (bool), frame (bool) }
   */
  async function build(entries, opts = {}) {
    const PDFLib = globalThis.PDFLib;
    const { PDFDocument, rgb } = PDFLib;
    const U = RA.util;
    const fmt = FORMATS[opts.format] || FORMATS.a4_70x37;
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(globalThis.fontkit);
    const F = await pdf.embedFont(U.base64ToBytes(RA.assets.fontRegular), { subset: true });
    const FB = await pdf.embedFont(U.base64ToBytes(RA.assets.fontSemiBold), { subset: true });
    const charset = new Set(F.getCharacterSet());
    const clean = (s) => Array.from(String(s || '').replace(/[\r\n\t]+/g, ' ')).map((ch) => (charset.has(ch.codePointAt(0)) ? ch : '?')).join('');
    const INK = rgb(0.08, 0.1, 0.12);
    const MUTED = rgb(0.35, 0.39, 0.43);

    function fit(text, font, size, maxW) {
      let s = clean(text);
      if (font.widthOfTextAtSize(s, size) <= maxW) return s;
      while (s.length > 1 && font.widthOfTextAtSize(s + '…', size) > maxW) s = s.slice(0, -1);
      return s + '…';
    }

    function wrap(text, font, size, maxW, maxLines) {
      const words = clean(text).split(/ +/).filter(Boolean);
      const lines = [];
      let line = '';
      for (const w of words) {
        const cand = line ? line + ' ' + w : w;
        if (font.widthOfTextAtSize(cand, size) <= maxW) { line = cand; continue; }
        if (line) lines.push(line);
        line = w;
        if (lines.length === maxLines) break;
      }
      if (line && lines.length < maxLines) lines.push(line);
      if (lines.length === maxLines) {
        const rest = words.join(' ');
        if (lines.join(' ').length < rest.length) lines[maxLines - 1] = fit(lines[maxLines - 1] + ' …', font, size, maxW);
      }
      return lines.map((l) => fit(l, font, size, maxW));
    }

    function drawLabel(page, x, yTop, w, h, e) {
      const pad = (h < 32 ? 2 : 3) * MM;
      const W = w * MM;
      const H = h * MM;
      const small = h < 32;
      const s1 = small ? 7.5 : h > 45 ? 10.5 : 8.5;
      const s2 = small ? 7 : h > 45 ? 10 : 8;
      const s3 = small ? 6 : h > 45 ? 8 : 6.8;
      if (opts.frame) page.drawRectangle({ x, y: yTop - H, width: W, height: H, borderColor: rgb(0.8, 0.82, 0.85), borderWidth: 0.4 });
      let qrSize = 0;
      if (opts.qr !== false && e.qr && globalThis.qrcode) {
        // QR-Code oben rechts; die Fußzeile (Menge, Termin) läuft darunter über die volle Breite
        qrSize = Math.min(H - 2 * pad - s2 * 1.6, W * 0.34);
        const m = RA.epc.matrix(e.qr);
        const n = m.length;
        const mod = qrSize / n;
        const qx = x + W - pad - qrSize;
        const qy = yTop - pad - qrSize;
        m.forEach((row, r) => {
          let start = -1;
          for (let c = 0; c <= n; c++) {
            const dark = c < n && row[c];
            if (dark && start < 0) start = c;
            if (!dark && start >= 0) { page.drawRectangle({ x: qx + start * mod, y: qy + (n - r - 1) * mod, width: (c - start) * mod, height: mod + 0.02, color: rgb(0, 0, 0) }); start = -1; }
          }
        });
      }
      const tw = W - 2 * pad - (qrSize ? qrSize + 2 * MM : 0);
      let y = yTop - pad - s1;
      const line = (text, font, size, color) => { if (!text) return; page.drawText(text, { x: x + pad, y, size, font, color: color || INK }); y -= size * 1.22; };
      line(fit(e.head, FB, s1, tw), FB, s1);
      line(fit(e.customer, F, s2, tw), F, s2, MUTED);
      const nameLines = wrap(e.name, FB, s2, tw, small ? 1 : 2);
      for (const l of nameLines) line(l, FB, s2);
      if (!small && e.details && y - s3 > yTop - H + pad + s2 * 1.3) line(fit(e.details, F, s3, tw), F, s3, MUTED);
      // Fußzeile: Menge links, Termin rechts
      const by = yTop - H + pad + 1;
      const fullW = W - 2 * pad;
      const qtyText = fit(e.qty, FB, s2, fullW * 0.48);
      page.drawText(qtyText, { x: x + pad, y: by, size: s2, font: FB, color: INK });
      if (e.deadline) {
        const room = fullW - FB.widthOfTextAtSize(qtyText, s2) - 3 * MM;
        // Bei wenig Platz die kurze Form „bis TT.MM.JJJJ“ verwenden
        const variants = [e.deadline, e.deadline.replace(/^fertig /, ''), e.deadline.replace(/^fertig bis /, '')];
        const t = variants.find((v) => F.widthOfTextAtSize(clean(v), s3) <= room) || fit(variants[2], F, s3, room);
        page.drawText(clean(t), { x: x + pad + fullW - F.widthOfTextAtSize(clean(t), s3), y: by, size: s3, font: F, color: INK });
      }
    }

    if (fmt.single) {
      for (const e of entries) {
        const page = pdf.addPage([fmt.w * MM, fmt.h * MM]);
        drawLabel(page, 0, fmt.h * MM, fmt.w, fmt.h, e);
      }
    } else {
      const perPage = fmt.cols * fmt.rows;
      let slot = Math.min(Math.max((Number(opts.start) || 1) - 1, 0), perPage - 1);
      let page = null;
      for (const e of entries) {
        if (!page || slot >= perPage) { page = pdf.addPage([fmt.page[0] * MM, fmt.page[1] * MM]); if (slot >= perPage) slot = 0; }
        const col = slot % fmt.cols;
        const row = Math.floor(slot / fmt.cols);
        const x = (fmt.x0 + col * (fmt.w + fmt.gapX)) * MM;
        const yTop = (fmt.page[1] - fmt.y0 - row * (fmt.h + fmt.gapY)) * MM;
        drawLabel(page, x, yTop, fmt.w, fmt.h, e);
        slot++;
      }
    }
    pdf.setTitle('Etiketten');
    pdf.setProducer('Rechnungen-App (pdf-lib)');
    return pdf.save();
  }

  /** Einträge für einen Auftrag erzeugen. */
  function entriesFor(order, itemIds, perPiece) {
    const M = RA.money;
    const L = RA.legal;
    const U = RA.util;
    const out = [];
    const buyer = order.buyer || {};
    order.items.forEach((it, i) => {
      if (itemIds && !itemIds.includes(it.id)) return;
      const qty = M.parseCanonical(it.quantity, 4) || 0n;
      const qtyText = `${M.fmtQty(qty)} ${L.unitLabel(it.unit)}`;
      const base = {
        head: `${order.number} · Pos. ${i + 1}`, customer: buyer.name || '', name: it.name, details: [it.articleNo ? 'Art.-Nr. ' + it.articleNo : '', it.details].filter(Boolean).join(' · '),
        deadline: order.deadline ? 'fertig bis ' + U.fmtDate(order.deadline) : '', qr: `${order.number} Pos. ${i + 1}`,
      };
      const whole = qty > 0n && qty % 10000n === 0n ? Number(qty / 10000n) : 0;
      if (perPiece && whole > 1) {
        const n = Math.min(whole, 200);
        for (let k = 1; k <= n; k++) out.push(Object.assign({}, base, { qty: `Stück ${k} von ${whole}`, qr: `${base.qr} #${k}` }));
      } else out.push(Object.assign({}, base, { qty: qtyText }));
    });
    return out;
  }

  RA.labels = { FORMATS, build, entriesFor };
})(globalThis.RA = globalThis.RA || {});
