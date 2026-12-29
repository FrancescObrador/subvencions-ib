#!/usr/bin/env node
/**
 * Post-ingest privacy and integrity verification gate for data/caib/subvencions.json.
 * Runs in CI before publishing to GitHub Releases. Never prints raw row contents or PII.
 */
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  ALLOWED_KEYS,
  ANONYMOUS_ID,
  ANONYMOUS_NAME,
  isValidLegalEntityNif,
  normalizeNif,
  sanitizeHttpUrl,
} from "./anonymize.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_PATH = join(__dirname, "..", "data", "caib", "subvencions.json");
const MIN_ROWS = 80000;

const ALLOWED_KEY_SET = new Set(ALLOWED_KEYS);
const STRING_FIELDS = [
  "departament",
  "convocatoria",
  "bases_reguladores",
  "codi_concessio",
  "data_concessio",
  "beneficiari_nif",
  "beneficiari_nom",
  "instrument",
];

// Matches unmasked/formatted Spanish DNI, NIE, K/L/M NIF, masked NIFs, and local file:// URLs.
const PII_IN_TEXT = [
  /\b(?:ES)?\d{2}[.\s\-\u2010-\u2015\u2212]?\d{3}[.\s\-\u2010-\u2015\u2212]?\d{3}[\s\-\u2010-\u2015\u2212]?[A-Z]\b/i,
  /\b(?:ES)?[XYZKLM][\s.\-\u2010-\u2015\u2212]?\d{7}[\s\-\u2010-\u2015\u2212]?[A-Z]\b/i,
  /(?<![A-Z0-9*])\*{3,4}\d{3,4}\*{1,2}(?![A-Z0-9*])/i,
  /\bfile:\/\//i,
];
const DISALLOWED_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function containsPiiPattern(value) {
  return PII_IN_TEXT.some((re) => re.test(value));
}

function verify(filePath) {
  const rows = JSON.parse(readFileSync(filePath, "utf-8"));
  if (!Array.isArray(rows) || rows.length < MIN_ROWS) {
    throw new Error(`Expected array with >= ${MIN_ROWS} rows, got ${Array.isArray(rows) ? rows.length : typeof rows}`);
  }

  const counts = {
    badSchemaKeys: 0,
    nonStringField: 0,
    nonAnonInvalidNif: 0,
    unnormalizedNif: 0,
    anonWithCode: 0,
    anonWithWrongName: 0,
    badBasesUrl: 0,
    piiPatternInText: 0,
    controlCharsInText: 0,
    invalidAmount: 0,
    invalidYear: 0,
  };

  for (const r of rows) {
    if (!r || typeof r !== "object" || Array.isArray(r)) {
      throw new Error("Dataset contains a non-object row");
    }
    const keys = Object.keys(r);
    if (keys.length !== ALLOWED_KEYS.length || keys.some((k) => !ALLOWED_KEY_SET.has(k))) {
      counts.badSchemaKeys += 1;
    }

    for (const field of STRING_FIELDS) {
      if (typeof r[field] !== "string") {
        counts.nonStringField += 1;
      }
    }

    if (r.beneficiari_nif === ANONYMOUS_ID) {
      if (r.codi_concessio !== "") counts.anonWithCode += 1;
      if (r.beneficiari_nom !== ANONYMOUS_NAME) counts.anonWithWrongName += 1;
    } else if (!isValidLegalEntityNif(r.beneficiari_nif)) {
      counts.nonAnonInvalidNif += 1;
    } else if (r.beneficiari_nif !== normalizeNif(r.beneficiari_nif)) {
      counts.unnormalizedNif += 1;
    }

    if (typeof r.bases_reguladores === "string" && r.bases_reguladores !== "") {
      if (sanitizeHttpUrl(r.bases_reguladores) === "") {
        counts.badBasesUrl += 1;
      }
    }

    for (const field of STRING_FIELDS) {
      const val = r[field];
      if (typeof val !== "string") continue;
      if (DISALLOWED_CONTROL_CHARS.test(val)) {
        counts.controlCharsInText += 1;
      }
      if (field === "beneficiari_nif") continue;
      if (containsPiiPattern(val)) {
        counts.piiPatternInText += 1;
      }
    }

    if (typeof r.import_concedit !== "number" || !Number.isFinite(r.import_concedit) || r.import_concedit <= 0) {
      counts.invalidAmount += 1;
    }
    if (!Number.isInteger(r.year) || r.year < 1990 || r.year > 2100) {
      counts.invalidYear += 1;
    }
  }

  const failures = Object.entries(counts).filter(([, n]) => n > 0);
  console.log(`Verified ${rows.length} rows. Violation counts:`, counts);
  if (failures.length > 0) {
    throw new Error(
      `Verification failed: ${failures.map(([k, n]) => `${k}=${n}`).join(", ")}`
    );
  }
}

try {
  verify(process.argv[2] || DEFAULT_PATH);
} catch (err) {
  console.error("Dataset verification failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
}
