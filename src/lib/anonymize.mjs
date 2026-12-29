/**
 * RD 130/2019 art. 7.7: whoever reuses the published subsidies must first
 * anonymize personal data. Only beneficiaries with a valid legal-entity NIF
 * (Orden EHA/451/2008 Mod-10 checksum, excluding E/J entities whose names often
 * contain natural persons) keep their name; anything else is anonymized.
 * The grant code is dropped too, as it leads back to the beneficiary name.
 * External URLs in bases_reguladores are strictly limited to credential-free
 * http(s) URLs so local file:/// paths (which may contain staff DNIs/usernames)
 * and unsafe schemes never leave the pipeline.
 * Always projects strictly to the 10 known schema fields so unexpected keys
 * (e.g. raw_nom or original_nif) can never pass through.
 */
export const ANONYMOUS_ID = "ANONIMITZAT";
export const ANONYMOUS_NAME = "Persones físiques (anonimitzat)";
export const ALLOWED_KEYS = [
  "departament",
  "convocatoria",
  "bases_reguladores",
  "codi_concessio",
  "data_concessio",
  "beneficiari_nif",
  "beneficiari_nom",
  "import_concedit",
  "instrument",
  "year",
];

// Legal-entity prefixes with full separate legal personality.
// Explicitly excludes E (Comunitats de Béns / Herències Jacents) and J (Societats Civils).
const LEGAL_ENTITY_STRUCTURE = /^([A-DFGHNP-SUVW])(\d{7})([0-9A-J])$/;
const DIGIT_CONTROL_ONLY = new Set(["A", "B", "H"]);
const LETTER_CONTROL_ONLY = new Set(["N", "P", "Q", "R", "S", "W"]);
const CONTROL_LETTERS = "JABCDEFGHI";

/** Normalize a raw NIF string for validation and storage. */
export function normalizeNif(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/[-\u2010-\u2015\u2212]/g, "");
}

/** Validate Spanish legal-entity NIF structure, prefix and Mod-10 checksum (Orden EHA/451/2008). */
export function isValidLegalEntityNif(raw) {
  const norm = normalizeNif(raw);
  const match = LEGAL_ENTITY_STRUCTURE.exec(norm);
  if (!match) return false;

  const [, letter, digits, control] = match;
  // Reject all-zero placeholder CIFs (e.g. B00000000, P0000000J) which pass Mod-10 by coincidence.
  if (digits === "0000000") return false;
  let sum = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = Number(digits[i]);
    if (i % 2 === 0) {
      const doubled = d * 2;
      sum += Math.floor(doubled / 10) + (doubled % 10);
    } else {
      sum += d;
    }
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  const checkLetter = CONTROL_LETTERS[checkDigit];

  if (DIGIT_CONTROL_ONLY.has(letter)) return control === String(checkDigit);
  if (LETTER_CONTROL_ONLY.has(letter)) return control === checkLetter;
  return control === String(checkDigit) || control === checkLetter;
}

/** Allow only credential-free http(s) URLs with no control characters. */
export function sanitizeHttpUrl(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    if (parsed.username !== "" || parsed.password !== "") return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function asString(value) {
  return typeof value === "string" ? value : "";
}

/**
 * Sanitize and anonymize a single subsidy row, strictly projecting to ALLOWED_KEYS.
 * Optional `suppressedNifs` supports GDPR Art. 17/21 opt-out suppression.
 */
export function anonymize(row, suppressedNifs) {
  if (!row || typeof row !== "object") {
    return {
      departament: "",
      convocatoria: "",
      bases_reguladores: "",
      codi_concessio: "",
      data_concessio: "",
      beneficiari_nif: ANONYMOUS_ID,
      beneficiari_nom: ANONYMOUS_NAME,
      import_concedit: 0,
      instrument: "",
      year: 0,
    };
  }

  const base = {
    departament: asString(row.departament),
    convocatoria: asString(row.convocatoria),
    bases_reguladores: sanitizeHttpUrl(row.bases_reguladores),
    codi_concessio: asString(row.codi_concessio),
    data_concessio: asString(row.data_concessio),
    beneficiari_nif: ANONYMOUS_ID,
    beneficiari_nom: ANONYMOUS_NAME,
    import_concedit: typeof row.import_concedit === "number" && Number.isFinite(row.import_concedit) ? row.import_concedit : 0,
    instrument: asString(row.instrument),
    year: typeof row.year === "number" && Number.isInteger(row.year) ? row.year : 0,
  };

  const normNif = normalizeNif(row.beneficiari_nif);
  let isSuppressed = false;
  if (suppressedNifs) {
    for (const entry of suppressedNifs) {
      if (normalizeNif(entry) === normNif && normNif !== "") {
        isSuppressed = true;
        break;
      }
    }
  }

  if (isValidLegalEntityNif(normNif) && !isSuppressed) {
    return {
      ...base,
      beneficiari_nif: normNif,
      beneficiari_nom: asString(row.beneficiari_nom),
    };
  }

  return {
    ...base,
    codi_concessio: "",
    beneficiari_nif: ANONYMOUS_ID,
    beneficiari_nom: ANONYMOUS_NAME,
  };
}
