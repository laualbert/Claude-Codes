'use strict';
/*
 * Exakte Dezimalrechnung mit BigInt (keine Gleitkomma-Rundungsfehler).
 * Ein Wert wird als ganze Zahl mit fester Nachkommastellenzahl ("scale") dargestellt:
 * 12,34 € mit scale 2 = 1234n.
 */
(function (RA) {
  const pow10 = (n) => 10n ** BigInt(n);

  /** Kaufmännisch runden (halbe Einheiten vom Nullpunkt weg) beim Wechsel der Nachkommastellen. */
  function rescale(value, fromScale, toScale) {
    if (toScale >= fromScale) return value * pow10(toScale - fromScale);
    const div = pow10(fromScale - toScale);
    const neg = value < 0n;
    const abs = neg ? -value : value;
    let q = abs / div;
    if ((abs % div) * 2n >= div) q += 1n;
    return neg ? -q : q;
  }

  function fromParts(neg, intPart, fracPart, scale) {
    if (!/^\d*$/.test(intPart) || !/^\d*$/.test(fracPart) || intPart + fracPart === '') return null;
    let v = BigInt((intPart || '0') + fracPart.padEnd(scale, '0').slice(0, scale));
    const rest = fracPart.slice(scale);
    if (rest && rest[0] >= '5') v += 1n;
    return neg ? -v : v;
  }

  /**
   * Liest Benutzereingaben im deutschen Format ("1.234,56", "1234,5", "12.5", "-3").
   * Gibt einen BigInt mit `scale` Nachkommastellen zurück oder null bei ungültiger Eingabe.
   */
  function parseInput(input, scale) {
    if (input === null || input === undefined) return null;
    if (typeof input === 'bigint') return input * pow10(scale);
    let s = String(input).trim().replace(/[\s\u00a0\u202f€%]/g, '');
    if (!s) return null;
    let neg = false;
    if (/^[-−–]/.test(s)) { neg = true; s = s.slice(1); } else if (s[0] === '+') s = s.slice(1);
    const hasComma = s.includes(',');
    const hasDot = s.includes('.');
    let intPart = s;
    let fracPart = '';
    if (hasComma && hasDot) {
      const decSep = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
      const thouSep = decSep === ',' ? '.' : ',';
      const parts = s.split(decSep);
      if (parts.length !== 2) return null;
      const groups = parts[0].split(thouSep);
      if (groups.length > 1 && !groups.slice(1).every((g) => g.length === 3)) return null;
      intPart = groups.join('');
      fracPart = parts[1];
    } else if (hasComma) {
      const parts = s.split(',');
      if (parts.length !== 2) return null;
      [intPart, fracPart] = parts;
    } else if (hasDot) {
      const parts = s.split('.');
      if (parts.length > 2) {
        if (!parts.slice(1).every((g) => g.length === 3) || !/^\d{1,3}$/.test(parts[0])) return null;
        intPart = parts.join('');
      } else if (parts[1].length === 3 && /^[1-9]\d{0,2}$/.test(parts[0])) {
        // Deutsches Tausendertrennzeichen: "1.234" = 1234
        intPart = parts.join('');
      } else {
        [intPart, fracPart] = parts;
      }
    }
    return fromParts(neg, intPart, fracPart, scale);
  }

  /** Liest gespeicherte Werte im kanonischen Format ("1234.5", "-3"). */
  function parseCanonical(input, scale) {
    if (input === null || input === undefined || input === '') return null;
    if (typeof input === 'number') input = String(input);
    const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(input).trim());
    if (!m) return null;
    return fromParts(m[1] === '-', m[2], m[3] || '', scale);
  }

  /** BigInt -> kanonischer Text ohne überflüssige Nullen ("1234.5"). */
  function toCanonical(value, scale, minFrac = 0) {
    const neg = value < 0n;
    const abs = neg ? -value : value;
    const s = abs.toString().padStart(scale + 1, '0');
    const intPart = s.slice(0, s.length - scale) || '0';
    let frac = scale ? s.slice(s.length - scale) : '';
    while (frac.length > minFrac && frac.endsWith('0')) frac = frac.slice(0, -1);
    return (neg && abs !== 0n ? '-' : '') + intPart + (frac ? '.' + frac : '');
  }

  /** Feste Nachkommastellen mit Punkt, z. B. für XML ("1234.50"). */
  function toFixed(value, scale, decimals) {
    const v = rescale(value, scale, decimals);
    const neg = v < 0n;
    const abs = neg ? -v : v;
    const s = abs.toString().padStart(decimals + 1, '0');
    const intPart = s.slice(0, s.length - decimals);
    const frac = decimals ? '.' + s.slice(s.length - decimals) : '';
    return (neg && abs !== 0n ? '-' : '') + intPart + frac;
  }

  function groupThousands(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /** Deutsche Darstellung, z. B. 123456n (scale 2) -> "1.234,56". */
  function format(value, scale, minFrac = 2, maxFrac = 2) {
    if (value === null || value === undefined) return '';
    let v = value;
    let s = scale;
    if (maxFrac < scale) { v = rescale(value, scale, maxFrac); s = maxFrac; }
    const neg = v < 0n;
    const abs = neg ? -v : v;
    const str = abs.toString().padStart(s + 1, '0');
    const intPart = str.slice(0, str.length - s);
    let frac = s ? str.slice(str.length - s) : '';
    while (frac.length > minFrac && frac.endsWith('0')) frac = frac.slice(0, -1);
    while (frac.length < minFrac) frac += '0';
    return (neg && abs !== 0n ? '-' : '') + groupThousands(intPart) + (frac ? ',' + frac : '');
  }

  /** Cent-Betrag -> "1.234,56 €" */
  const fmtMoney = (cents, currency = '€') => format(BigInt(cents), 2) + '\u00a0' + currency;

  /** Menge -> "1,5" (bis 4 Nachkommastellen). */
  const fmtQty = (qty4) => format(qty4, 4, 0, 4);

  /** Einzelpreis -> mindestens 2, höchstens 4 Nachkommastellen. */
  const fmtPrice = (price4) => format(price4, 4, 2, 4);

  /** Prozentsatz (scale 2) -> "19" bzw. "5,5". */
  const fmtPercent = (p2) => format(p2, 2, 0, 2);

  /** Prozentwert eines Betrags: amount (scale 2) * percent (scale 2) / 100, kaufmännisch auf Cent gerundet. */
  const percentOf = (amount2, percent2) => rescale(amount2 * percent2, 6, 2);

  RA.money = {
    pow10, rescale, parseInput, parseCanonical, toCanonical, toFixed, format, fmtMoney, fmtQty, fmtPrice, fmtPercent, percentOf,
  };
})(globalThis.RA = globalThis.RA || {});
