'use strict';
/*
 * PDF-Erzeugung mit pdf-lib: Geschäftsbrief nach DIN 5008 (Form B, Fensterumschlag),
 * PDF/A-3b mit eingebetteter ZUGFeRD-/Factur-X-XML (hybride E-Rechnung).
 */
(function (RA) {
  const MM = 72 / 25.4;
  const W = 595.28;
  const H = 841.89;
  const ML = 25 * MM;
  const RIGHT = W - 20 * MM;
  const CW = RIGHT - ML;
  const BOTTOM = 36 * MM;
  const PRODUCER = 'Rechnungen-App (pdf-lib 1.17.1)';
  const CREATOR = 'Rechnungen-App';

  function hex(color, PDFLib) {
    const m = /^#?([0-9a-f]{6})$/i.exec(color || '');
    const v = m ? parseInt(m[1], 16) : 0x1f4e79;
    return PDFLib.rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
  }

  function lighten(color, amount, PDFLib) {
    const m = /^#?([0-9a-f]{6})$/i.exec(color || '');
    const v = m ? parseInt(m[1], 16) : 0x1f4e79;
    const mix = (c) => (c + (255 - c) * amount) / 255;
    return PDFLib.rgb(mix((v >> 16) & 255), mix((v >> 8) & 255), mix(v & 255));
  }

  const xmpEsc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const xmpDate = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

  function buildXmp({ title, author, subject, keywords, date, facturx }) {
    const fx = facturx ? `
  <rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
   <pdfaExtension:schemas>
    <rdf:Bag>
     <rdf:li rdf:parseType="Resource">
      <pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
      <pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI>
      <pdfaSchema:prefix>fx</pdfaSchema:prefix>
      <pdfaSchema:property>
       <rdf:Seq>
        <rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentFileName</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The name of the embedded XML document</pdfaProperty:description></rdf:li>
        <rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentType</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The type of the hybrid document in capital letters, e.g. INVOICE or ORDER</pdfaProperty:description></rdf:li>
        <rdf:li rdf:parseType="Resource"><pdfaProperty:name>Version</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The actual version of the standard applying to the embedded XML document</pdfaProperty:description></rdf:li>
        <rdf:li rdf:parseType="Resource"><pdfaProperty:name>ConformanceLevel</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The conformance level of the embedded XML document</pdfaProperty:description></rdf:li>
       </rdf:Seq>
      </pdfaSchema:property>
     </rdf:li>
    </rdf:Bag>
   </pdfaExtension:schemas>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
   <fx:DocumentType>INVOICE</fx:DocumentType>
   <fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>
   <fx:Version>1.0</fx:Version>
   <fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>
  </rdf:Description>` : '';
    const d = xmpDate(date);
    return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
   <pdfaid:part>3</pdfaid:part>
   <pdfaid:conformance>B</pdfaid:conformance>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
   <dc:format>application/pdf</dc:format>
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmpEsc(title)}</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>${xmpEsc(author)}</rdf:li></rdf:Seq></dc:creator>
   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xmpEsc(subject)}</rdf:li></rdf:Alt></dc:description>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <pdf:Producer>${xmpEsc(PRODUCER)}</pdf:Producer>
   <pdf:Keywords>${xmpEsc(keywords)}</pdf:Keywords>
  </rdf:Description>
  <rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
   <xmp:CreatorTool>${xmpEsc(CREATOR)}</xmp:CreatorTool>
   <xmp:CreateDate>${d}</xmp:CreateDate>
   <xmp:ModifyDate>${d}</xmp:ModifyDate>
   <xmp:MetadataDate>${d}</xmp:MetadataDate>
  </rdf:Description>${fx}
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  }

  /**
   * Erzeugt das Rechnungs-PDF.
   * @param {object} doc  { inv, seller, buyer, totals }
   * @param {object} opts { draft, xml (String|null), accent, logo (dataURL), giroCode, date }
   * @returns {Promise<Uint8Array>}
   */
  async function build(doc, opts = {}) {
    const PDFLib = globalThis.PDFLib;
    const fontkit = globalThis.fontkit;
    if (!PDFLib || !fontkit) throw new Error('PDF-Bibliothek nicht geladen');
    const { PDFDocument, PDFName, PDFString, PDFHexString, AFRelationship, degrees } = PDFLib;
    const U = RA.util;
    const M = RA.money;
    const L = RA.legal;
    const T = RA.texts;
    const { inv, seller: c, buyer: b, totals: t } = doc;
    const mode = L.TAX_MODES[inv.taxMode] || L.TAX_MODES.standard;
    const draft = !!opts.draft;

    const INK = PDFLib.rgb(0.11, 0.13, 0.16);
    const MUTED = PDFLib.rgb(0.38, 0.42, 0.47);
    const LINE = PDFLib.rgb(0.83, 0.86, 0.89);
    const ACCENT = hex(opts.accent, PDFLib);
    const ACCENT_BG = lighten(opts.accent, 0.9, PDFLib);

    const pdf = await PDFDocument.create({ updateMetadata: false });
    pdf.registerFontkit(fontkit);
    const serif = opts.font === 'serif' && RA.assets.fontSerifRegular;
    const F = await pdf.embedFont(U.base64ToBytes(serif ? RA.assets.fontSerifRegular : RA.assets.fontRegular), { subset: true });
    const FB = await pdf.embedFont(U.base64ToBytes(serif ? RA.assets.fontSerifBold : RA.assets.fontSemiBold), { subset: true });
    const charset = new Set(F.getCharacterSet());

    // Zeichen ohne Glyphe (PDF/A verbietet .notdef) durch "?" ersetzen
    const clean = (s) => Array.from(String(s === null || s === undefined ? '' : s).replace(/\r\n?/g, '\n').replace(/\t/g, ' '))
      .map((ch) => (ch === '\n' || charset.has(ch.codePointAt(0)) ? ch : '?')).join('');
    const width = (s, font, size) => font.widthOfTextAtSize(s, size);

    function wrap(text, font, size, maxW) {
      const out = [];
      for (const para of clean(text).split('\n')) {
        if (!para.trim()) { out.push(''); continue; }
        let line = '';
        for (let word of para.split(/ +/)) {
          const cand = line ? line + ' ' + word : word;
          if (width(cand, font, size) <= maxW) { line = cand; continue; }
          if (line) out.push(line);
          line = '';
          while (width(word, font, size) > maxW && word.length > 1) {
            let i = word.length - 1;
            while (i > 1 && width(word.slice(0, i), font, size) > maxW) i--;
            out.push(word.slice(0, i));
            word = word.slice(i);
          }
          line = word;
        }
        out.push(line);
      }
      while (out.length && out[out.length - 1] === '') out.pop();
      return out;
    }

    function draw(page, str, x, y, o = {}) {
      const s = clean(str);
      if (!s) return 0;
      const font = o.font || F;
      const size = o.size || 9.5;
      const w = width(s, font, size);
      const dx = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
      page.drawText(s, { x: dx, y, size, font, color: o.color || INK });
      return w;
    }

    const top = (mm) => H - mm * MM;
    const pages = [];
    const footerCols = T.footerColumns(c);
    // Spaltenbreiten der Fußzeile nach Inhalt verteilen (lange E-Mail/IBAN nicht umbrechen)
    const footerLayout = (() => {
      const nat = footerCols.map((col) => Math.max(...col.map((e) => width(clean(e), F, 6.8))) + 8);
      const total = nat.reduce((a, b) => a + b, 0) || 1;
      const last = nat.length - 1;
      const fixed = nat.slice(0, last).reduce((a, b) => a + b, 0);
      let w;
      if (total <= CW) {
        w = nat.map((v) => v + (CW - total) / nat.length);
      } else if (CW - fixed >= 100) {
        // Letzte Spalte (Steuer/Register) darf umbrechen, die anderen behalten ihre Breite
        w = nat.slice();
        w[last] = CW - fixed;
      } else {
        // Max-Min-Verteilung: schmale Spalten behalten ihre Breite, breite Spalten teilen sich den Rest
        w = nat.slice();
        let remaining = CW;
        const order = nat.map((v, i) => i).sort((a, b) => nat[a] - nat[b]);
        order.forEach((idx, k) => {
          w[idx] = Math.min(nat[idx], remaining / (order.length - k));
          remaining -= w[idx];
        });
      }
      const x = [];
      w.reduce((acc, v, i) => { x[i] = acc; return acc + v; }, ML);
      return { w, x };
    })();

    function decorate(page) {
      if (draft) {
        page.drawText('ENTWURF', { x: 120, y: 260, size: 110, font: FB, color: PDFLib.rgb(0.97, 0.86, 0.86), rotate: degrees(35) });
      }
      // Falz- und Lochmarken (DIN 5008)
      for (const mm of [105, 210]) page.drawLine({ start: { x: 4 * MM, y: top(mm) }, end: { x: 8 * MM, y: top(mm) }, thickness: 0.5, color: LINE });
      page.drawLine({ start: { x: 4 * MM, y: top(148.5) }, end: { x: 10 * MM, y: top(148.5) }, thickness: 0.5, color: LINE });
      // Fußzeile mit Pflichtangaben des Unternehmens
      const fy = 30 * MM;
      page.drawLine({ start: { x: ML, y: fy }, end: { x: RIGHT, y: fy }, thickness: 0.5, color: LINE });
      footerCols.forEach((col, i) => {
        let y = fy - 10;
        for (const entry of col) {
          for (const line of wrap(entry, F, 6.8, footerLayout.w[i] - 7)) {
            if (y < 8 * MM) break;
            draw(page, line, footerLayout.x[i], y, { size: 6.8, color: MUTED });
            y -= 8.6;
          }
        }
      });
    }

    function addPage() {
      const page = pdf.addPage([W, H]);
      pages.push(page);
      decorate(page);
      return page;
    }

    // ---------- Seite 1: Briefkopf ----------
    let page = addPage();
    // Briefkopf nach Corporate Design: Logo rechts, links oder mittig; Firmenname ein-/ausblendbar
    const logoPos = ['left', 'center'].includes(opts.logoPos) ? opts.logoPos : 'right';
    const showName = opts.showName !== false;
    let logoBottom = top(12);
    let logo = null;
    if (opts.logo && /^data:image\/(jpeg|png);base64,/.test(opts.logo)) {
      try {
        const bytes = U.base64ToBytes(opts.logo.split(',')[1]);
        const img = opts.logo.startsWith('data:image/png') ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
        const maxH = ({ S: 14, M: 22, L: 30 }[opts.logoSize] || 22) * MM;
        const scale = Math.min((logoPos === 'center' ? 90 : 60) * MM / img.width, Math.min(maxH, (logoPos === 'center' && showName ? 18 : 30) * MM) / img.height);
        logo = { img, w: img.width * scale, h: img.height * scale };
      } catch (e) { /* Logo optional */ }
    }
    // Inhabername im Briefkopf (bei Kleingewerbe mit Geschäftsbezeichnung Pflichtangabe „vollständiger Name“)
    const subline = [c.owner && c.owner !== c.name ? 'Inh. ' + c.owner : '', c.street, [c.zip, c.city].filter(Boolean).join(' '), c.phone ? 'Tel. ' + c.phone : '', c.email].filter(Boolean).join('  ·  ');
    if (logo) {
      const lx = logoPos === 'left' ? ML : logoPos === 'center' ? (W - logo.w) / 2 : RIGHT - logo.w;
      page.drawImage(logo.img, { x: lx, y: top(10) - logo.h, width: logo.w, height: logo.h });
      logoBottom = top(10) - logo.h;
    }
    if (logoPos === 'center') {
      const base = logo ? logoBottom - 6 : top(18);
      if (showName) draw(page, c.name, W / 2, base - 9, { font: FB, size: 15, color: ACCENT, align: 'center' });
      draw(page, subline, W / 2, base - (showName ? 22 : 8), { size: 8, color: MUTED, align: 'center' });
    } else {
      const nx = logoPos === 'left' ? RIGHT : ML;
      const align = logoPos === 'left' ? 'right' : 'left';
      if (showName) draw(page, c.name, nx, top(18), { font: FB, size: 15, color: ACCENT, align });
      draw(page, subline, nx, top(showName ? 23.5 : 18), { size: 8, color: MUTED, align });
    }

    // Rücksendeangabe + Empfänger (Anschriftfeld ab 45 mm)
    const sender = [c.name, c.street, [c.zip, c.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
    const senderShown = wrap(sender, F, 6.5, 85 * MM)[0] || '';
    const sw = draw(page, senderShown, ML, top(50), { size: 6.5, color: MUTED });
    page.drawLine({ start: { x: ML, y: top(50.9) }, end: { x: ML + sw, y: top(50.9) }, thickness: 0.4, color: MUTED });
    let ay = top(57);
    for (const line of T.buyerAddressLines(b).slice(0, 7)) {
      for (const part of wrap(line, F, 10, 85 * MM)) { draw(page, part, ML, ay, { size: 10 }); ay -= 12.5; }
    }

    // Infoblock rechts
    const IX = 122 * MM;
    let iy = Math.min(top(52), logoBottom - 18);
    for (const [label, value] of T.infoRows(inv, t, b, draft)) {
      draw(page, label, IX, iy, { size: 8.5, color: MUTED });
      const maxW = RIGHT - IX - width(clean(label), F, 8.5) - 8;
      const v = wrap(value, F, 8.5, maxW)[0] || '';
      draw(page, v, RIGHT, iy, { size: 8.5, align: 'right', font: label.startsWith('Rechnungsnr') || label.startsWith('Storno-Nr') ? FB : F });
      iy -= 12.5;
    }

    let y = Math.min(top(103), ay - 20, iy - 16);
    draw(page, T.subject(inv, draft), ML, y, { font: FB, size: 14 });
    y -= 24;

    function ensure(h, onNewPage) {
      if (y - h >= BOTTOM) return;
      page = addPage();
      y = top(25);
      if (onNewPage) onNewPage();
    }

    function paragraph(text, o = {}) {
      const size = o.size || 9.5;
      const lh = o.lh || size * 1.42;
      for (const line of wrap(text, o.font || F, size, o.width || CW)) {
        ensure(lh);
        draw(page, line, o.x || ML, y - size, { size, font: o.font || F, color: o.color || INK });
        y -= lh;
      }
    }

    const introText = T.intro(inv);
    if (introText) { paragraph(introText, { size: 10 }); y -= 8; }

    // ---------- Positionstabelle ----------
    const showRate = !!mode.perLineRate;
    const colTotalR = RIGHT;
    const colRateR = RIGHT - 74;
    const colPriceR = showRate ? colRateR - 36 : RIGHT - 74;
    const colUnitL = colPriceR - 66 - 40;
    const colQtyR = colUnitL - 6;
    const colDescL = ML + 22;
    const descW = colQtyR - 46 - colDescL;

    function tableHeader() {
      const hy = y - 9;
      const o = { size: 8, color: MUTED, font: FB };
      draw(page, 'Pos.', ML, hy, o);
      draw(page, 'Beschreibung', colDescL, hy, o);
      draw(page, 'Menge', colQtyR, hy, Object.assign({ align: 'right' }, o));
      draw(page, 'Einheit', colUnitL, hy, o);
      draw(page, 'Einzelpreis', colPriceR, hy, Object.assign({ align: 'right' }, o));
      if (showRate) draw(page, 'USt.', colRateR, hy, Object.assign({ align: 'right' }, o));
      draw(page, 'Gesamt', colTotalR, hy, Object.assign({ align: 'right' }, o));
      y -= 14;
      page.drawLine({ start: { x: ML, y }, end: { x: RIGHT, y }, thickness: 0.9, color: ACCENT });
      y -= 2;
    }

    ensure(60);
    tableHeader();
    for (const l of t.lines) {
      const it = l.item;
      const nameLines = wrap(it.name, F, 9.5, descW);
      const detailText = [it.articleNo ? 'Art.-Nr. ' + it.articleNo : '', it.details || ''].filter(Boolean).join('\n');
      const detailLines = detailText ? wrap(detailText, F, 8.2, descW) : [];
      ensure(Math.min(16 + nameLines.length * 12.5 + detailLines.length * 10.5, 120), tableHeader);
      y -= 4;
      const by = y - 9.5;
      draw(page, String(l.index), ML, by, { size: 9.5, color: MUTED });
      draw(page, M.fmtQty(l.qty), colQtyR, by, { size: 9.5, align: 'right' });
      draw(page, L.unitLabel(it.unit), colUnitL, by, { size: 9.5 });
      draw(page, M.fmtPrice(l.price), colPriceR, by, { size: 9.5, align: 'right' });
      if (showRate) draw(page, M.fmtPercent(l.rate) + ' %', colRateR, by, { size: 9.5, align: 'right' });
      draw(page, M.format(l.net, 2), colTotalR, by, { size: 9.5, align: 'right' });
      nameLines.forEach((line, i) => {
        if (i > 0) ensure(12.5, tableHeader);
        draw(page, line, colDescL, y - 9.5, { size: 9.5 });
        y -= 12.5;
      });
      for (const line of detailLines) {
        ensure(10.5, tableHeader);
        draw(page, line, colDescL, y - 8.2, { size: 8.2, color: MUTED });
        y -= 10.5;
      }
      y -= 4;
      page.drawLine({ start: { x: ML, y }, end: { x: RIGHT, y }, thickness: 0.4, color: LINE });
    }

    // ---------- Summen ----------
    const rows = [];
    const euro = (v) => M.fmtMoney(v);
    if (mode.perLineRate) {
      rows.push(['Summe netto', euro(t.net)]);
      for (const g of t.breakdown) rows.push([`zzgl. ${M.fmtPercent(g.rate)} % USt. auf ${euro(g.base)}`, euro(g.tax)]);
    } else if (inv.taxMode !== 'kleinunternehmer') {
      rows.push(['Summe netto', euro(t.net)]);
      rows.push(['Umsatzsteuer', euro(0n)]);
    }
    ensure(rows.length * 15 + 40);
    y -= 8;
    for (const [label, value] of rows) {
      draw(page, label, RIGHT - 90, y - 9.5, { size: 9.5, align: 'right', color: MUTED });
      draw(page, value, RIGHT, y - 9.5, { size: 9.5, align: 'right' });
      y -= 15;
    }
    y -= 3;
    const totalLabel = T.totalLabel(inv);
    page.drawRectangle({ x: RIGHT - 250, y: y - 20, width: 250 + 2, height: 22, color: ACCENT_BG });
    draw(page, totalLabel, RIGHT - 90, y - 14, { size: 10.5, align: 'right', font: FB });
    draw(page, euro(t.gross), RIGHT - 4, y - 14, { size: 10.5, align: 'right', font: FB });
    y -= 34;

    // ---------- Hinweise ----------
    const note = L.taxNote(inv);
    if (note) { paragraph(note, { font: FB, size: 9.5 }); y -= 6; }
    const pNote = T.propertyNote(inv);
    if (pNote) { paragraph(pNote, { size: 9.5 }); y -= 6; }

    const payText = T.payment(inv, t, c);
    const qrData = !draft && T.isInvoice(inv) && opts.giroCode !== false && inv.kind !== 'cancellation' && inv.paymentMeans === 'transfer' && L.isValidIban(c.iban)
      ? RA.epc.payload({ name: c.accountHolder || c.name, iban: c.iban, bic: c.bic, amountCents: t.gross, text: (inv.number ? 'Rechnung ' + inv.number : '') })
      : null;
    if (qrData) {
      const qrSize = 26 * MM;
      const textW = CW - qrSize - 10 * MM;
      const lines = wrap(payText, F, 9.5, textW);
      const blockH = Math.max(lines.length * 13.5, qrSize + 12);
      ensure(blockH + 4);
      let ly = y;
      for (const line of lines) { draw(page, line, ML, ly - 9.5, { size: 9.5 }); ly -= 13.5; }
      const mtx = RA.epc.matrix(qrData);
      const n = mtx.length;
      const m = qrSize / n;
      const qx = RIGHT - qrSize;
      const qy = y - qrSize;
      mtx.forEach((row, r) => {
        let cStart = -1;
        for (let col = 0; col <= n; col++) {
          const dark = col < n && row[col];
          if (dark && cStart < 0) cStart = col;
          if (!dark && cStart >= 0) {
            page.drawRectangle({ x: qx + cStart * m, y: qy + (n - r - 1) * m, width: (col - cStart) * m, height: m + 0.05, color: PDFLib.rgb(0, 0, 0) });
            cStart = -1;
          }
        }
      });
      draw(page, 'GiroCode – mit Banking-App scannen', qx + qrSize / 2, qy - 9, { size: 6.5, align: 'center', color: MUTED });
      y -= blockH + 6;
    } else {
      paragraph(payText);
      y -= 6;
    }

    if (inv.notes) { paragraph(inv.notes); y -= 6; }
    if (inv.closingText) { y -= 4; paragraph(inv.closingText, { size: 10 }); }
    if (opts.xml && !draft) { y -= 10; paragraph(T.EINVOICE_HINT, { size: 7, color: MUTED }); }

    // ---------- Seitenzahlen + Kopf auf Folgeseiten ----------
    const n = pages.length;
    pages.forEach((p, i) => {
      if (n > 1) draw(p, `Seite ${i + 1} von ${n}`, RIGHT, 30 * MM + 5, { size: 7, align: 'right', color: MUTED });
      if (i > 0) draw(p, `${T.subject(inv, draft)}  ·  ${b.name || ''}`, ML, top(15), { size: 8, color: MUTED });
    });

    // ---------- Metadaten, PDF/A-3 und E-Rechnung ----------
    const date = opts.date ? new Date(opts.date) : new Date();
    const title = T.subject(inv, draft);
    const subjectText = `${title} vom ${U.fmtDate(inv.date)} an ${b.name || ''}`.trim();
    const keywords = opts.xml ? 'Rechnung, E-Rechnung, ZUGFeRD, Factur-X, EN 16931' : ({ offer: 'Angebot', order: 'Auftragsbestätigung' }[inv.docType] || 'Rechnung');
    pdf.setTitle(clean(title), { showInWindowTitleBar: true });
    pdf.setAuthor(clean(c.name || ''));
    pdf.setSubject(clean(subjectText));
    pdf.setKeywords([keywords]);
    pdf.setProducer(PRODUCER);
    pdf.setCreator(CREATOR);
    pdf.setCreationDate(date);
    pdf.setModificationDate(date);
    pdf.setLanguage('de-DE');

    if (opts.xml && !draft) {
      await pdf.attach(U.utf8(opts.xml), 'factur-x.xml', {
        mimeType: 'text/xml',
        description: 'Factur-X/ZUGFeRD-Rechnungsdaten (EN 16931)',
        creationDate: date,
        modificationDate: date,
        afRelationship: AFRelationship.Alternative,
      });
    }

    const xmp = buildXmp({ title: clean(title), author: clean(c.name || ''), subject: clean(subjectText), keywords, date, facturx: !!(opts.xml && !draft) });
    const metadata = pdf.context.stream(U.utf8(xmp), { Type: 'Metadata', Subtype: 'XML' });
    pdf.catalog.set(PDFName.of('Metadata'), pdf.context.register(metadata));

    const icc = pdf.context.flateStream(U.base64ToBytes(RA.assets.iccSRGB), { N: 3 });
    const intent = pdf.context.obj({
      Type: 'OutputIntent',
      S: 'GTS_PDFA1',
      OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'),
      RegistryName: PDFString.of('http://www.color.org'),
      Info: PDFString.of('sRGB IEC61966-2.1'),
      DestOutputProfile: pdf.context.register(icc),
    });
    pdf.catalog.set(PDFName.of('OutputIntents'), pdf.context.obj([pdf.context.register(intent)]));

    const idHex = (opts.documentId || U.randomHex(16)).slice(0, 32).padEnd(32, '0');
    const id = PDFHexString.of(idHex);
    pdf.context.trailerInfo.ID = pdf.context.obj([id, id]);

    return pdf.save({ useObjectStreams: false });
  }

  RA.pdf = { build, buildXmp };
})(globalThis.RA = globalThis.RA || {});
