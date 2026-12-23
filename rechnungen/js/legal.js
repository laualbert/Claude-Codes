'use strict';
/*
 * Rechtliche Regeln (Stand: Dezember 2026) – Steuerfälle, Pflichtangaben-Prüfung, Hinweise.
 * Grundlagen: § 14, § 14a, § 19 UStG, § 33, § 34a UStDV, § 14b UStG / § 147 AO,
 * Wachstumschancengesetz (E-Rechnung), EN 16931 / XRechnung 3.0.
 * Keine Steuerberatung – die Prüfung hilft, typische Fehler zu vermeiden.
 */
(function (RA) {
  const EU = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT',
    'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];

  const COUNTRIES = [
    ['DE', 'Deutschland'], ['AT', 'Österreich'], ['CH', 'Schweiz'], ['BE', 'Belgien'], ['BG', 'Bulgarien'],
    ['CY', 'Zypern'], ['CZ', 'Tschechien'], ['DK', 'Dänemark'], ['EE', 'Estland'], ['ES', 'Spanien'],
    ['FI', 'Finnland'], ['FR', 'Frankreich'], ['GR', 'Griechenland'], ['HR', 'Kroatien'], ['HU', 'Ungarn'],
    ['IE', 'Irland'], ['IT', 'Italien'], ['LT', 'Litauen'], ['LU', 'Luxemburg'], ['LV', 'Lettland'],
    ['MT', 'Malta'], ['NL', 'Niederlande'], ['PL', 'Polen'], ['PT', 'Portugal'], ['RO', 'Rumänien'],
    ['SE', 'Schweden'], ['SI', 'Slowenien'], ['SK', 'Slowakei'], ['LI', 'Liechtenstein'], ['NO', 'Norwegen'],
    ['IS', 'Island'], ['GB', 'Vereinigtes Königreich'], ['US', 'Vereinigte Staaten'], ['CA', 'Kanada'],
    ['AU', 'Australien'], ['NZ', 'Neuseeland'], ['JP', 'Japan'], ['CN', 'China'], ['IN', 'Indien'],
    ['KR', 'Südkorea'], ['SG', 'Singapur'], ['AE', 'Vereinigte Arabische Emirate'], ['IL', 'Israel'],
    ['TR', 'Türkei'], ['UA', 'Ukraine'], ['RS', 'Serbien'], ['BA', 'Bosnien und Herzegowina'],
    ['ME', 'Montenegro'], ['MK', 'Nordmazedonien'], ['AL', 'Albanien'], ['MD', 'Moldau'], ['BR', 'Brasilien'],
    ['MX', 'Mexiko'], ['ZA', 'Südafrika'],
  ];
  const countryName = (code) => (COUNTRIES.find((c) => c[0] === code) || [code, code])[1];
  const isEU = (code) => EU.includes(code);

  /* Einheiten nach UN/ECE Recommendation 20 (Pflicht in E-Rechnungen). */
  const UNITS = [
    ['H87', 'Stk.'], ['HUR', 'Std.'], ['DAY', 'Tag'], ['WEE', 'Woche'], ['MON', 'Monat'], ['ANN', 'Jahr'],
    ['MIN', 'Min.'], ['LS', 'pauschal'], ['C62', 'Einheit'], ['KMT', 'km'], ['KGM', 'kg'], ['MTR', 'm'],
    ['MTK', 'm²'], ['MTQ', 'm³'], ['LTR', 'l'], ['SET', 'Set'],
  ];
  const unitLabel = (code) => (UNITS.find((u) => u[0] === code) || [code, code])[1];

  /* suffix = Rechtsformzusatz, der in der Firma stehen muss (bzw. bei Kleingewerbe nicht stehen darf). */
  const REGISTERED_SUFFIX = /\b(GmbH|UG|AG|OHG|KG|eGbR|PartG|SE)\b|e\.\s?K(fm|fr)?\.|e\.\s?V\./;
  const LEGAL_FORMS = {
    kleingewerbe: { label: 'Kleingewerbe / Einzelunternehmen (ohne Handelsregister)', register: false, directors: false, person: true },
    freiberuf: { label: 'Freiberufler/in', register: false, directors: false, person: true },
    ek: { label: 'Eingetragener Kaufmann (e. K.)', register: true, directors: false, suffix: /e\.\s?K(fm|fr)?\.|eingetragene[rn]? Kauf(mann|frau)/i, suffixText: 'e. K.' },
    gbr: { label: 'GbR (nicht eingetragen)', register: false, directors: false, person: true },
    egbr: { label: 'eGbR (im Gesellschaftsregister)', register: true, directors: false, suffix: /eGbR|eingetragene Gesellschaft bürgerlichen Rechts/i, suffixText: 'eGbR' },
    partg: { label: 'Partnerschaftsgesellschaft', register: true, directors: false, suffix: /Partner|PartG/i, suffixText: 'und Partner / PartG' },
    ohg: { label: 'OHG', register: true, directors: false, suffix: /\bOHG\b|offene Handelsgesellschaft/i, suffixText: 'OHG' },
    kg: { label: 'KG / GmbH & Co. KG', register: true, directors: false, suffix: /\bKG\b|Kommanditgesellschaft/i, suffixText: 'KG' },
    gmbh: { label: 'GmbH', register: true, directors: true, suffix: /GmbH|Gesellschaft mit beschränkter Haftung/i, suffixText: 'GmbH' },
    ug: { label: 'UG (haftungsbeschränkt)', register: true, directors: true, suffix: /UG\s*\(haftungsbeschränkt\)|Unternehmergesellschaft \(haftungsbeschränkt\)/i, suffixText: 'UG (haftungsbeschränkt)' },
    ag: { label: 'AG', register: true, directors: true, suffix: /\bAG\b|Aktiengesellschaft/, suffixText: 'AG' },
    ev: { label: 'Eingetragener Verein (e. V.)', register: true, directors: false, suffix: /e\.\s?V\./, suffixText: 'e. V.' },
    sonstige: { label: 'Sonstige', register: false, directors: false },
  };

  /** Passt der Name zur Rechtsform? (Rechtsformzusatz nach § 19 HGB, § 4 GmbHG, § 5a GmbHG, § 4 AktG) */
  function legalFormIssue(c) {
    const lf = LEGAL_FORMS[c.legalForm];
    const name = String(c.name || '');
    if (!lf || !name) return '';
    if (lf.person && REGISTERED_SUFFIX.test(name)) return 'Ihr Name enthält einen Rechtsformzusatz (z. B. „GmbH“ oder „e. K.“), der ohne Handelsregistereintrag nicht verwendet werden darf. Bitte Rechtsform oder Namen prüfen.';
    if (lf.suffix && !lf.suffix.test(name)) return `Die Firma muss den Rechtsformzusatz „${lf.suffixText}“ enthalten (z. B. § 19 HGB, § 4 GmbHG). Bitte den vollständigen Namen eintragen.`;
    return '';
  }

  const PAYMENT_MEANS = {
    transfer: { code: '58', label: 'Überweisung (SEPA)' },
    cash: { code: '10', label: 'Barzahlung' },
    other: { code: 'ZZZ', label: 'Sonstige (z. B. PayPal)' },
  };

  const KU_TEXT = 'Umsatzsteuerfrei aufgrund der Kleinunternehmerregelung gemäß § 19 UStG.';
  const RC_TEXT = 'Steuerschuldnerschaft des Leistungsempfängers';
  // § 14 Abs. 4 Nr. 9 UStG: Werklieferung/sonstige Leistung im Zusammenhang mit einem Grundstück an Nichtunternehmer
  const PROPERTY_NOTE = 'Hinweis: Sie sind gesetzlich verpflichtet, diese Rechnung, einen Zahlungsbeleg oder eine andere beweiskräftige Unterlage zwei Jahre lang aufzubewahren (§ 14b Abs. 1 Satz 5 UStG).';

  /*
   * Steuerfälle. cat = Umsatzsteuerkategorie nach EN 16931 (UNCL 5305),
   * vatex = Befreiungsgrund-Code (BT-121), note = Pflichthinweis auf der Rechnung.
   */
  const TAX_MODES = {
    standard: {
      label: 'Regelbesteuerung (19 % / 7 %)',
      help: 'Normale Umsatzsteuer. Steuersatz je Position: 19 %, 7 % oder 0 % (z. B. Photovoltaik nach § 12 Abs. 3 UStG).',
      perLineRate: true,
    },
    kleinunternehmer: {
      label: 'Ohne Mehrwertsteuer – Kleinunternehmer (§ 19 UStG)',
      help: 'Keine Mehrwertsteuer (typisch für Kleingewerbe). Voraussetzung: Kleinunternehmerregelung beim Finanzamt gewählt, Vorjahresumsatz max. 25.000 € und laufendes Jahr max. 100.000 €.',
      cat: 'E', note: KU_TEXT,
    },
    reverse_13b: {
      label: 'Reverse Charge Inland (§ 13b UStG, z. B. Bauleistungen)',
      help: 'Der Kunde schuldet die Umsatzsteuer (z. B. Bauleistungen an Bauunternehmer, Gebäudereinigung). Rechnung ohne Umsatzsteuer.',
      cat: 'AE', vatex: 'VATEX-EU-AE', note: RC_TEXT + ' (§ 13b UStG).', buyerVatId: true,
    },
    eu_service: {
      label: 'Dienstleistung an Unternehmen in der EU (Reverse Charge)',
      help: 'B2B-Dienstleistung an ein Unternehmen in einem anderen EU-Land (§ 3a Abs. 2, § 13b UStG). Beide USt-IdNrn. sind Pflicht; Meldung in der Zusammenfassenden Meldung.',
      cat: 'AE', vatex: 'VATEX-EU-AE', note: RC_TEXT + ' (Reverse Charge).', sellerVatId: true, buyerVatId: true, buyerRegion: 'eu',
    },
    eu_goods: {
      label: 'Innergemeinschaftliche Lieferung (Waren in die EU)',
      help: 'Warenlieferung an ein Unternehmen in einem anderen EU-Land. Steuerfrei nach § 4 Nr. 1 Buchst. b, § 6a UStG. Beide USt-IdNrn. und ein Liefernachweis sind nötig.',
      cat: 'K', vatex: 'VATEX-EU-IC', note: 'Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b i. V. m. § 6a UStG).',
      sellerVatId: true, buyerVatId: true, buyerRegion: 'eu', delivery: true,
    },
    export: {
      label: 'Ausfuhrlieferung (Waren in ein Nicht-EU-Land)',
      help: 'Warenlieferung in ein Drittland. Steuerfrei nach § 4 Nr. 1 Buchst. a, § 6 UStG; Ausfuhrnachweis aufbewahren.',
      cat: 'G', vatex: 'VATEX-EU-G', note: 'Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1 Buchst. a i. V. m. § 6 UStG).',
      buyerRegion: 'non-eu', delivery: true,
    },
    non_taxable: {
      label: 'Dienstleistung an Unternehmen außerhalb der EU (nicht steuerbar)',
      help: 'B2B-Dienstleistung an ein Unternehmen im Drittland, z. B. Schweiz oder USA: Leistungsort im Ausland (§ 3a Abs. 2 UStG), in Deutschland nicht steuerbar.',
      cat: 'O', vatex: 'VATEX-EU-O', note: 'Nicht im Inland steuerbare Leistung (Leistungsort im Drittland, § 3a Abs. 2 UStG).',
      buyerRegion: 'non-eu',
    },
    exempt: {
      label: 'Steuerfreie Leistung nach § 4 UStG',
      help: 'Z. B. Heilbehandlungen (§ 4 Nr. 14), Unterricht (§ 4 Nr. 21), Vermietung (§ 4 Nr. 12). Die Befreiungsvorschrift muss auf der Rechnung stehen.',
      cat: 'E', customReason: true,
    },
  };

  const STANDARD_RATES = ['19', '7', '0'];

  function taxNote(inv) {
    const mode = TAX_MODES[inv.taxMode] || TAX_MODES.standard;
    if (mode.customReason) return (inv.exemptReason || '').trim();
    return mode.note || '';
  }

  /* --- Formatprüfungen --- */
  function normalizeIban(iban) { return String(iban || '').replace(/\s+/g, '').toUpperCase(); }

  function isValidIban(iban) {
    const s = normalizeIban(iban);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
    if (s.startsWith('DE') && s.length !== 22) return false;
    const rearranged = s.slice(4) + s.slice(0, 4);
    let rem = 0;
    for (const ch of rearranged) {
      const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
      for (const d of v) rem = (rem * 10 + Number(d)) % 97;
    }
    return rem === 1;
  }

  const formatIban = (iban) => normalizeIban(iban).replace(/(.{4})/g, '$1 ').trim();
  const isValidBic = (bic) => /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(String(bic || '').replace(/\s/g, '').toUpperCase());
  const normalizeVatId = (v) => String(v || '').replace(/[\s.\-]/g, '').toUpperCase();

  function isValidVatId(v) {
    const s = normalizeVatId(v);
    if (s.startsWith('DE')) return /^DE\d{9}$/.test(s);
    return /^(AT|BE|BG|CY|CZ|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI|CHE|GB|NO)[0-9A-Z+*]{2,13}$/.test(s);
  }

  /** Steuernummer: 10 bis 13 Ziffern, mit oder ohne Schrägstriche. */
  function isValidTaxNumber(v) {
    const digits = String(v || '').replace(/[\s/]/g, '');
    return /^\d{10,13}$/.test(digits);
  }

  const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(String(e || '').trim());
  const isValidLeitwegId = (l) => /^\d{2,12}(-[0-9A-Za-z]{1,30})?-\d{2}$/.test(String(l || '').trim());

  /* --- Hinweise zur E-Rechnungspflicht abhängig vom Datum --- */
  function eInvoiceStatus(iso) {
    const y = Number(String(iso).slice(0, 4));
    if (y <= 2026) {
      return {
        title: 'E-Rechnung: Übergangsphase bis Ende 2026',
        text: 'Seit 1.1.2025 müssen alle Unternehmen E-Rechnungen empfangen können. Für Umsätze bis 31.12.2026 dürfen Sie noch Papier- oder PDF-Rechnungen ausstellen (PDF nur mit Zustimmung des Empfängers). Ab 1.1.2027 ist die E-Rechnung bei Inlandsumsätzen an Unternehmen Pflicht, wenn Ihr Gesamtumsatz 2026 über 800.000 € lag; für alle anderen ab 1.1.2028.',
      };
    }
    if (y === 2027) {
      return {
        title: 'E-Rechnung: Pflicht ab 2027 bei über 800.000 € Vorjahresumsatz',
        text: 'Bei Inlandsumsätzen an Unternehmen müssen Sie ab 1.1.2027 E-Rechnungen ausstellen, wenn Ihr Gesamtumsatz 2026 über 800.000 € lag. Darunter sind Papier/PDF (mit Zustimmung) noch bis 31.12.2027 erlaubt.',
      };
    }
    return {
      title: 'E-Rechnung: Pflicht für alle B2B-Inlandsumsätze',
      text: 'Seit 1.1.2028 müssen Rechnungen an inländische Unternehmen als E-Rechnung (XRechnung oder ZUGFeRD ab 2.0.1, Profil EN 16931) ausgestellt werden. Ausnahmen: Kleinunternehmer, Kleinbetragsrechnungen bis 250 € und Fahrausweise.',
    };
  }

  const KU_LIMIT_PREV = 2500000n; // 25.000,00 € in Cent
  const KU_LIMIT_CURR = 10000000n; // 100.000,00 € in Cent
  const SMALL_INVOICE_LIMIT = 25000n; // 250,00 € brutto

  /* --- Prüfung der Pflichtangaben --- */
  function validateInvoice(inv, ctx) {
    const { settings, customer, totals } = ctx;
    const errors = [];
    const warnings = [];
    const infos = [];
    const err = (field, msg) => errors.push({ field, msg });
    const warn = (field, msg) => warnings.push({ field, msg });
    const info = (field, msg) => infos.push({ field, msg });

    const c = (settings && settings.company) || {};
    const mode = TAX_MODES[inv.taxMode];
    if (!mode) err('taxMode', 'Bitte einen Steuerfall auswählen.');
    const modeKey = mode ? inv.taxMode : 'standard';
    const isCancellation = inv.kind === 'cancellation';

    const gross = totals ? totals.gross : 0n;
    const smallInvoice = totals && gross > 0n && gross <= SMALL_INVOICE_LIMIT &&
      !['reverse_13b', 'eu_service', 'eu_goods'].includes(modeKey) && !isCancellation;
    if (smallInvoice) info('totals', 'Kleinbetragsrechnung (bis 250 € brutto): vereinfachte Pflichtangaben nach § 33 UStDV möglich.');

    // Rechnungssteller
    if (!c.name) err('company.name', 'Name bzw. Firma des Rechnungsstellers fehlt (Einstellungen › Firma).');
    if (!c.street || !c.zip || !c.city) err('company.address', 'Vollständige Anschrift des Rechnungsstellers fehlt (Einstellungen › Firma).');
    const hasTaxId = (c.taxNumber && c.taxNumber.trim()) || (c.vatId && c.vatId.trim());
    if (!hasTaxId) {
      if (smallInvoice) warn('company.tax', 'Steuernummer oder USt-IdNr. fehlt. Bei Kleinbetragsrechnungen nicht zwingend, aber für E-Rechnungen nötig.');
      else err('company.tax', 'Steuernummer oder USt-IdNr. des Rechnungsstellers fehlt (§ 14 Abs. 4 Nr. 2 UStG).');
    }
    if (c.taxNumber && !isValidTaxNumber(c.taxNumber)) warn('company.taxNumber', 'Die Steuernummer sieht ungewöhnlich aus (erwartet 10–13 Ziffern). Bitte nicht die persönliche Steuer-ID verwenden.');
    if (c.vatId && !isValidVatId(c.vatId)) warn('company.vatId', 'Die USt-IdNr. hat ein ungewöhnliches Format (DE + 9 Ziffern).');
    const lf = LEGAL_FORMS[c.legalForm];
    if (lf && lf.register && (!c.registerCourt || !c.registerNumber)) {
      warn('company.register', 'Für Ihre Rechtsform gehören Registergericht und Registernummer auf Geschäftsbriefe und Rechnungen (z. B. § 37a HGB, § 35a GmbHG).');
    }
    const lfIssue = legalFormIssue(c);
    if (lfIssue) warn('company.name', lfIssue);
    if (lf && lf.directors && !c.managingDirectors) {
      warn('company.directors', 'Bei GmbH, UG und AG müssen alle Geschäftsführer bzw. Vorstände auf Rechnungen stehen (§ 35a GmbHG, § 80 AktG).');
    }

    // Kunde
    if (!customer) {
      err('customer', 'Bitte einen Kunden auswählen.');
    } else {
      if (!customer.name) err('customer.name', 'Name des Kunden fehlt (§ 14 Abs. 4 Nr. 1 UStG).');
      if (!customer.street || !customer.zip || !customer.city) {
        if (smallInvoice) info('customer.address', 'Kundenanschrift unvollständig – bei Kleinbetragsrechnungen erlaubt, für E-Rechnungen aber nötig.');
        else err('customer.address', 'Vollständige Anschrift des Kunden fehlt (§ 14 Abs. 4 Nr. 1 UStG).');
      }
      if (!customer.country) err('customer.country', 'Land des Kunden fehlt.');
      if (customer.vatId && !isValidVatId(customer.vatId)) warn('customer.vatId', 'Die USt-IdNr. des Kunden hat ein ungewöhnliches Format.');
      if (customer.type === 'b2g' && !customer.leitwegId) warn('customer.leitwegId', 'Öffentliche Auftraggeber verlangen meist eine XRechnung mit Leitweg-ID. Bitte beim Kunden die Leitweg-ID eintragen.');
      if (customer.leitwegId && !isValidLeitwegId(customer.leitwegId)) warn('customer.leitwegId', 'Die Leitweg-ID hat ein ungewöhnliches Format (z. B. 04011000-12345-12).');
    }

    // Daten
    if (!RA.util.isISODate(inv.date)) err('date', 'Rechnungsdatum fehlt (§ 14 Abs. 4 Nr. 3 UStG).');
    else if (inv.date > RA.util.todayISO()) warn('date', 'Das Rechnungsdatum liegt in der Zukunft.');
    if (inv.serviceMode === 'period') {
      if (!RA.util.isISODate(inv.serviceStart) || !RA.util.isISODate(inv.serviceEnd)) err('service', 'Leistungszeitraum unvollständig (§ 14 Abs. 4 Nr. 6 UStG).');
      else if (inv.serviceStart > inv.serviceEnd) err('service', 'Der Leistungszeitraum endet vor seinem Beginn.');
    } else if (!RA.util.isISODate(inv.serviceDate)) {
      err('service', 'Liefer- bzw. Leistungsdatum fehlt (§ 14 Abs. 4 Nr. 6 UStG).');
    }
    const serviceEnd = inv.serviceMode === 'period' ? inv.serviceEnd : inv.serviceDate;
    if (RA.util.isISODate(serviceEnd) && RA.util.isISODate(inv.date) && customer && customer.type !== 'b2c' && !isCancellation) {
      if (RA.util.daysBetween(serviceEnd, inv.date) > 183) {
        warn('date', 'Rechnungen an Unternehmen sind innerhalb von sechs Monaten nach der Leistung auszustellen (§ 14 Abs. 2 UStG).');
      }
    }
    if (inv.paymentDays !== '' && inv.paymentDays !== undefined && (!/^\d{1,3}$/.test(String(inv.paymentDays)))) {
      err('paymentDays', 'Zahlungsziel bitte als Anzahl Tage (0–999) angeben.');
    }

    // Positionen
    const items = inv.items || [];
    if (!items.length) err('items', 'Mindestens eine Position ist nötig (§ 14 Abs. 4 Nr. 5 UStG).');
    items.forEach((it, i) => {
      const n = i + 1;
      if (!String(it.name || '').trim()) err(`items.${i}.name`, `Position ${n}: Bezeichnung der Leistung fehlt (§ 14 Abs. 4 Nr. 5 UStG).`);
      const q = RA.money.parseCanonical(it.quantity, 4);
      if (q === null || q === 0n) err(`items.${i}.quantity`, `Position ${n}: Menge fehlt oder ist 0.`);
      const p = RA.money.parseCanonical(it.price, 4);
      if (p === null) err(`items.${i}.price`, `Position ${n}: Einzelpreis fehlt.`);
      else if (p < 0n) err(`items.${i}.price`, `Position ${n}: Einzelpreis darf nicht negativ sein. Für Rabatte bitte eine negative Menge eingeben (z. B. −1 × 50,00 €).`);
      if (modeKey === 'standard' && !STANDARD_RATES.includes(String(it.taxRate))) err(`items.${i}.taxRate`, `Position ${n}: Bitte Steuersatz 19 %, 7 % oder 0 % wählen.`);
    });
    if (totals && !isCancellation && gross <= 0n && items.length) warn('totals', 'Der Rechnungsbetrag ist 0 oder negativ. Für Korrekturen bitte die Storno-Funktion nutzen.');

    // Steuerfall-spezifisch
    if (mode) {
      const cc = customer ? customer.country : '';
      if (mode.sellerVatId && !c.vatId) err('company.vatId', `Für „${mode.label}“ ist Ihre USt-IdNr. Pflicht (§ 14a UStG).`);
      if (mode.buyerVatId && customer && !customer.vatId) err('customer.vatId', `Für „${mode.label}“ ist die USt-IdNr. des Kunden Pflicht.`);
      if (mode.buyerRegion === 'eu' && customer && (cc === 'DE' || !isEU(cc))) err('customer.country', 'Dieser Steuerfall gilt nur für Kunden in einem anderen EU-Land.');
      if (mode.buyerRegion === 'non-eu' && customer && isEU(cc)) err('customer.country', 'Dieser Steuerfall gilt nur für Kunden außerhalb der EU.');
      if (modeKey === 'reverse_13b' && customer && cc !== 'DE') warn('customer.country', '§ 13b-Fälle im Inland betreffen normalerweise Kunden in Deutschland.');
      if (mode.customReason && !String(inv.exemptReason || '').trim()) err('exemptReason', 'Bitte die Steuerbefreiung angeben, z. B. „Steuerfrei gemäß § 4 Nr. 14 Buchst. a UStG“.');
      if (modeKey === 'eu_service' || modeKey === 'eu_goods') info('taxMode', 'Diesen Umsatz müssen Sie in der Zusammenfassenden Meldung (ZM) an das BZSt melden. Rechnung bis zum 15. des Folgemonats ausstellen (§ 14a Abs. 1 UStG).');
      if (modeKey === 'standard' && customer && customer.type !== 'b2c' && cc && cc !== 'DE' && isEU(cc) && customer.vatId) {
        info('taxMode', 'Kunde ist ein Unternehmen im EU-Ausland: Prüfen Sie, ob „Reverse Charge“ bzw. „Innergemeinschaftliche Lieferung“ passt.');
      }
    }

    // Kleinunternehmer
    const ku = !!(settings && settings.tax && settings.tax.kleinunternehmer);
    if (ku && modeKey === 'standard' && totals && totals.tax > 0n) {
      warn('taxMode', 'Sie sind als Kleinunternehmer eingestellt, die Rechnung weist aber Umsatzsteuer aus. Unberechtigt ausgewiesene Steuer wird geschuldet (§ 14c UStG).');
    }
    if (!ku && modeKey === 'kleinunternehmer') warn('taxMode', 'Die Kleinunternehmerregelung ist in den Einstellungen nicht aktiviert.');

    // Zahlung
    if (!isCancellation && inv.paymentMeans === 'transfer') {
      if (!c.iban) warn('company.iban', 'Für Überweisungen fehlt Ihre IBAN (Einstellungen › Bank). In E-Rechnungen ist sie Pflicht.');
      else if (!isValidIban(c.iban)) err('company.iban', 'Ihre IBAN ist ungültig (Prüfziffer stimmt nicht).');
    }
    const sk = RA.money.parseCanonical(inv.skontoPercent, 2);
    if (sk !== null && sk !== 0n) {
      if (sk < 0n || sk >= 10000n) err('skonto', 'Skonto-Prozentsatz ist ungültig.');
      if (!/^\d{1,3}$/.test(String(inv.skontoDays || ''))) err('skonto', 'Bitte die Skonto-Frist in Tagen angeben.');
    }

    // E-Rechnung
    if (customer && customer.type === 'b2b' && customer.country === 'DE' && modeKey !== 'kleinunternehmer' && !smallInvoice) {
      info('einvoice', 'Inlands-Rechnung an ein Unternehmen: Das PDF dieser App enthält eine E-Rechnung (ZUGFeRD, Profil EN 16931). Senden Sie das PDF unverändert.');
    }

    return { errors, warnings, infos, smallInvoice };
  }

  const ARTICLE_TYPES = { service: 'Dienstleistung', material: 'Material', product: 'Ware / Produkt' };

  /**
   * Prüfung für Angebote und Auftragsbestätigungen. Das sind keine Rechnungen im Sinne des UStG,
   * aber Geschäftsbriefe (Firmenangaben) – fehlende Rechnungs-Pflichtangaben werden nur als Hinweis gemeldet.
   */
  function validateQuote(doc, ctx) {
    const { settings, customer, totals } = ctx;
    const errors = [];
    const warnings = [];
    const infos = [];
    const err = (field, msg) => errors.push({ field, msg });
    const warn = (field, msg) => warnings.push({ field, msg });
    const c = (settings && settings.company) || {};
    const isOffer = doc.docType === 'offer';
    const mode = TAX_MODES[doc.taxMode];
    if (!mode) err('taxMode', 'Bitte einen Steuerfall auswählen.');
    if (!c.name) err('company.name', 'Name bzw. Firma fehlt (Einstellungen › Firma).');
    if (!c.street || !c.zip || !c.city) err('company.address', 'Ihre Anschrift fehlt (Einstellungen › Firma).');
    const lf = LEGAL_FORMS[c.legalForm];
    if (lf && lf.register && (!c.registerCourt || !c.registerNumber)) warn('company.register', 'Registergericht und Registernummer gehören auf alle Geschäftsbriefe (z. B. § 37a HGB, § 35a GmbHG).');
    const lfIssue = legalFormIssue(c);
    if (lfIssue) warn('company.name', lfIssue);
    if (!customer) err('customer', 'Bitte einen Kunden auswählen.');
    else {
      if (!customer.name) err('customer.name', 'Name des Kunden fehlt.');
      if (!customer.street || !customer.zip || !customer.city) warn('customer.address', 'Die Anschrift des Kunden ist unvollständig – für die spätere Rechnung ist sie Pflicht.');
    }
    if (!RA.util.isISODate(doc.date)) err('date', 'Datum fehlt.');
    if (isOffer) {
      if (!RA.util.isISODate(doc.validUntil)) warn('validUntil', 'Bitte eine Gültigkeit (Bindefrist) angeben, z. B. 30 Tage (§ 148 BGB).');
      else if (RA.util.isISODate(doc.date) && doc.validUntil < doc.date) err('validUntil', '„Gültig bis“ liegt vor dem Angebotsdatum.');
    } else if (!RA.util.isISODate(doc.deadline)) {
      warn('deadline', 'Kein Fertigstellungstermin – ohne Termin erscheint der Auftrag unter „ohne Termin“ in der Produktion.');
    } else if (RA.util.isISODate(doc.date) && doc.deadline < doc.date) {
      warn('deadline', 'Der Fertigstellungstermin liegt vor dem Auftragsdatum.');
    }
    const items = doc.items || [];
    if (!items.length) err('items', 'Mindestens eine Position ist nötig.');
    items.forEach((it, i) => {
      const n = i + 1;
      if (!String(it.name || '').trim()) err(`items.${i}.name`, `Position ${n}: Bezeichnung fehlt.`);
      const q = RA.money.parseCanonical(it.quantity, 4);
      if (q === null || q === 0n) err(`items.${i}.quantity`, `Position ${n}: Menge fehlt oder ist 0.`);
      const p = RA.money.parseCanonical(it.price, 4);
      if (p === null) err(`items.${i}.price`, `Position ${n}: Einzelpreis fehlt.`);
      else if (p < 0n) err(`items.${i}.price`, `Position ${n}: Einzelpreis darf nicht negativ sein – für Rabatte eine negative Menge verwenden.`);
      if (doc.taxMode === 'standard' && !STANDARD_RATES.includes(String(it.taxRate))) err(`items.${i}.taxRate`, `Position ${n}: Bitte Steuersatz 19 %, 7 % oder 0 % wählen.`);
    });
    if (mode) {
      const cc = customer ? customer.country : '';
      if (mode.sellerVatId && !c.vatId) warn('company.vatId', `Für „${mode.label}“ brauchen Sie auf der Rechnung Ihre USt-IdNr.`);
      if (mode.buyerVatId && customer && !customer.vatId) warn('customer.vatId', `Für „${mode.label}“ wird die USt-IdNr. des Kunden benötigt.`);
      if (mode.buyerRegion === 'eu' && customer && (cc === 'DE' || !isEU(cc))) warn('customer.country', 'Dieser Steuerfall gilt nur für Kunden in einem anderen EU-Land.');
      if (mode.buyerRegion === 'non-eu' && customer && isEU(cc)) warn('customer.country', 'Dieser Steuerfall gilt nur für Kunden außerhalb der EU.');
      if (mode.customReason && !String(doc.exemptReason || '').trim()) warn('exemptReason', 'Bitte die Steuerbefreiung angeben.');
    }
    const ku = !!(settings && settings.tax && settings.tax.kleinunternehmer);
    if (ku && doc.taxMode === 'standard' && totals && totals.tax > 0n) warn('taxMode', 'Sie sind als Kleinunternehmer eingestellt, der Beleg weist aber Umsatzsteuer aus.');
    if (customer && customer.type === 'b2c' && doc.taxMode === 'standard') infos.push({ field: 'totals', msg: 'Privatkunden: Der Gesamtpreis inkl. Umsatzsteuer steht auf dem Beleg (Preisangabenverordnung).' });
    return { errors, warnings, infos, smallInvoice: false };
  }

  /** Zusätzliche Anforderungen für XRechnung (Bund, Länder, Kommunen). */
  function validateForXRechnung(inv, ctx) {
    const { settings, customer } = ctx;
    const c = (settings && settings.company) || {};
    const errors = [];
    const e = (msg) => errors.push({ field: 'xrechnung', msg });
    if (!c.contactName && !c.name) e('XRechnung: Ansprechpartner fehlt (Einstellungen › Firma).');
    if (!c.phone) e('XRechnung: Telefonnummer des Rechnungsstellers fehlt (Einstellungen › Firma).');
    if (!c.email || !isValidEmail(c.email)) e('XRechnung: E-Mail-Adresse des Rechnungsstellers fehlt oder ist ungültig.');
    if (!customer || (!customer.email && !customer.leitwegId)) e('XRechnung: Beim Kunden wird eine E-Mail-Adresse oder Leitweg-ID benötigt.');
    if (customer && (!customer.street || !customer.zip || !customer.city)) e('XRechnung: Die Anschrift des Kunden ist unvollständig.');
    if (!c.city || !c.zip) e('XRechnung: Ihre Anschrift ist unvollständig.');
    if (inv.paymentMeans === 'transfer' && inv.kind !== 'cancellation' && !isValidIban(c.iban)) e('XRechnung: Für Überweisungen ist eine gültige IBAN nötig.');
    return errors;
  }

  RA.legal = {
    EU, COUNTRIES, countryName, isEU, UNITS, unitLabel, LEGAL_FORMS, legalFormIssue, PAYMENT_MEANS, TAX_MODES, STANDARD_RATES,
    KU_TEXT, PROPERTY_NOTE, taxNote, normalizeIban, isValidIban, formatIban, isValidBic, normalizeVatId, isValidVatId,
    isValidTaxNumber, isValidEmail, isValidLeitwegId, eInvoiceStatus, validateInvoice, validateQuote, validateForXRechnung, ARTICLE_TYPES,
    KU_LIMIT_PREV, KU_LIMIT_CURR, SMALL_INVOICE_LIMIT,
  };
})(globalThis.RA = globalThis.RA || {});
