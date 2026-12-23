'use strict';
/* GiroCode (EPC-QR, Version 002) für SEPA-Überweisungen per Banking-App. */
(function (RA) {
  function clip(s, n) { return String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n); }

  /** Inhalt des QR-Codes nach EPC069-12. amountCents als BigInt. */
  function payload({ name, iban, bic, amountCents, text }) {
    const M = RA.money;
    if (!iban || amountCents <= 0n || amountCents > 99999999999n) return null;
    return [
      'BCD', '002', '1', 'SCT',
      clip(bic, 11).replace(/\s/g, '').toUpperCase(),
      clip(name, 70),
      RA.legal.normalizeIban(iban),
      'EUR' + M.toFixed(amountCents, 2, 2),
      '', '',
      clip(text, 140),
    ].join('\n');
  }

  /** QR-Matrix (Fehlerkorrektur M) als Array von Zeilen mit true = dunkel. */
  function matrix(data) {
    const qrcode = globalThis.qrcode;
    if (!qrcode) throw new Error('QR-Bibliothek nicht geladen');
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const qr = qrcode(0, 'M');
    qr.addData(data, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    const rows = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(qr.isDark(r, c));
      rows.push(row);
    }
    return rows;
  }

  RA.epc = { payload, matrix };
})(globalThis.RA = globalThis.RA || {});
