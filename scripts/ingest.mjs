#!/usr/bin/env node
/**
 * CAIB Subvencions Ingest Script
 *
 * Downloads the CAIB public subsidies CSV and saves a cleaned JSON file
 * to data/caib/subvencions.json for use by the Next.js app.
 *
 * Usage: node scripts/ingest.mjs
 *        pnpm ingest
 */

import { mkdirSync, writeFileSync, statSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import https from "https";
import http from "http";
import { anonymize } from "./anonymize.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const CAIB_CSV_URL =
  "https://intranet.caib.es/opendatacataleg/files/dataset/transparencia/TRA__concessions_subvencions_ca.csv";

// On Vercel, download the pre-built JSON from GitHub Releases instead of
// fetching + parsing the raw CSV from the CAIB server (which is unreliable
// from Vercel's network). Set CAIB_DATA_URL to override the source.
const GITHUB_JSON_URL =
  "https://github.com/FrancescObrador/subvencions-ib/releases/download/data-latest/subvencions.json";

const OUTPUT_DIR = join(ROOT, "data", "caib");
const OUTPUT_PATH = join(OUTPUT_DIR, "subvencions.json");

const EXPECTED_COLUMNS = [
  "Departament",
  "Convocatòria",
  "Bases reguladores",
  "Codi de concessió",
  "Data de concessió",
  "CIF/NIF Beneficiari",
  "Nom Beneficiari",
  "Import",
  "Instrument",
];

/** Download a URL and return the full body as a Buffer */
function download(url, redirectCount = 0) {
  if (redirectCount > 5) return Promise.reject(new Error("Too many redirects"));
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith("https") ? https : http;
    const options = {
      timeout: 120000,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; subvencions-ib-ingest/1.0)",
        "Accept": "text/csv,text/plain,*/*",
      },
    };
    const req = protocol.get(url, options, (res) => {
      // Handle redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        console.log(`Redirecting to: ${res.headers.location}`);
        res.resume();
        return download(res.headers.location, redirectCount + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode}: ${url}`));
      }
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Request timeout"));
    });
  });
}

/** Download with retries */
async function downloadWithRetry(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await download(url);
    } catch (err) {
      if (attempt === retries) throw err;
      const wait = attempt * 5000;
      console.log(`Attempt ${attempt} failed: ${err.message}. Retrying in ${wait / 1000}s...`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

/**
 * Extract a 4-digit year from a YYYY-MM-DD date string.
 * Returns null if the string is empty or unparseable.
 */
function extractYear(dateStr) {
  if (!dateStr || dateStr.trim() === "") return null;
  const m = dateStr.trim().match(/^(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Split a CSV line by semicolon, respecting quoted fields.
 */
function splitLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ";" && !inQuotes) {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/** Columns are read by position: stop if the publisher renames or moves any of them. */
function assertHeader(headerLine) {
  const norm = (s) =>
    (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toUpperCase();
  const header = splitLine(headerLine).map(norm);
  const bad = Object.entries(EXPECTED_COLUMNS).filter(([i, name]) => header[i] !== norm(name));
  if (bad.length > 0) {
    // Never print what was found: without a header it would be a person's row in a public log.
    throw new Error(
      `Unexpected CSV header: ${bad.map(([i, name]) => `#${i} "${name}"`).join("; ")}`
    );
  }
}

/**
 * Refuse an empty or truncated download. 164,852 rows in Dec 2026; the floor is
 * low because the published release (July 2026) is about 30% smaller.
 */
const MIN_ROWS = 80000;
function assertComplete(rows) {
  if (!(rows.length >= MIN_ROWS)) {
    throw new Error(`Only ${rows.length} rows, expected at least ${MIN_ROWS}`);
  }
}

/** Download pre-built JSON from GitHub Releases and write it directly */
async function mainFromGithub() {
  console.log("CAIB Subvencions Ingest (Vercel mode)");
  console.log("======================================");
  console.log(`Source: ${GITHUB_JSON_URL}`);
  console.log("Downloading pre-built JSON from GitHub Releases...");

  const startTime = Date.now();
  const buffer = await downloadWithRetry(GITHUB_JSON_URL);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `Downloaded ${(buffer.length / 1024 / 1024).toFixed(1)} MB in ${elapsed}s`
  );

  const rows = JSON.parse(buffer.toString("utf-8"));
  assertComplete(rows);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(rows.map(anonymize)), "utf-8");

  const stat = statSync(OUTPUT_PATH);
  console.log(`File size: ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
  console.log("Done.");
}

/** Download and parse CSV from CAIB (local / GitHub Actions mode) */
async function mainFromCaib() {
  console.log("CAIB Subvencions Ingest");
  console.log("=======================");
  console.log(`Source: ${CAIB_CSV_URL}`);
  console.log("Downloading CSV...");

  const startTime = Date.now();
  const buffer = await downloadWithRetry(CAIB_CSV_URL);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `Downloaded ${(buffer.length / 1024 / 1024).toFixed(1)} MB in ${elapsed}s`
  );

  const text = buffer.toString("utf-8");
  const lines = text.split(/\r?\n/);
  console.log(`Total lines (including header): ${lines.length}`);

  assertHeader(lines[0].replace(/^\uFEFF/, ""));

  // Skip header row (index 0)
  const dataLines = lines.slice(1);

  const subvencions = [];
  let skippedNoIdentity = 0;
  let skippedNoAmount = 0;
  let skippedParseError = 0;

  for (let i = 0; i < dataLines.length; i++) {
    const line = dataLines[i];
    if (!line.trim()) continue; // skip empty lines

    const cols = splitLine(line);

    // Columns (0-indexed):
    // 0  Departament
    // 1  Convocatòria
    // 2  Bases reguladores
    // 3  Codi de concessió
    // 4  Data de concessió      (ISO: 2025-12-29)
    // 5  CIF/NIF Beneficiari    (may be masked: ****8850*)
    // 6  Nom Beneficiari
    // 7  Import                 (plain float)
    // 8  Instrument

    const departament = (cols[0] || "").trim();
    const convocatoria = (cols[1] || "").trim();
    const bases_reguladores = (cols[2] || "").trim();
    const codi_concessio = (cols[3] || "").trim();
    const data_concessio = (cols[4] || "").trim();
    const beneficiari_nif = (cols[5] || "").trim();
    const beneficiari_nom = (cols[6] || "").trim();
    const importRaw = (cols[7] || "").trim();
    const instrument = (cols[8] || "").trim();

    // Filter: require at least a NIF or a name
    if (!beneficiari_nif && !beneficiari_nom) {
      skippedNoIdentity++;
      continue;
    }

    // Parse amount — already a plain float (no comma decimal separator)
    const import_concedit = parseFloat(importRaw);
    if (!(import_concedit > 0)) {
      skippedNoAmount++;
      continue;
    }

    // Derive year from data_concessio
    const year = extractYear(data_concessio);
    if (!year) {
      skippedParseError++;
      continue;
    }

    subvencions.push({
      departament,
      convocatoria,
      bases_reguladores,
      codi_concessio,
      data_concessio,
      beneficiari_nif,
      beneficiari_nom,
      import_concedit,
      instrument,
      year,
    });
  }

  console.log(`\nParsing results:`);
  console.log(`  Subvencions kept:           ${subvencions.length.toLocaleString()}`);
  console.log(`  Skipped (no identity):      ${skippedNoIdentity.toLocaleString()}`);
  console.log(`  Skipped (zero/no amount):   ${skippedNoAmount.toLocaleString()}`);
  console.log(`  Skipped (parse error):      ${skippedParseError.toLocaleString()}`);

  assertComplete(subvencions);

  // Ensure output directory exists
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // Write JSON
  console.log(`\nWriting to: ${OUTPUT_PATH}`);
  writeFileSync(OUTPUT_PATH, JSON.stringify(subvencions.map(anonymize)), "utf-8");

  const stat = statSync(OUTPUT_PATH);
  console.log(`File size: ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
  console.log("Done.");
}

async function main() {
  // On Vercel, download the pre-built JSON from GitHub Releases.
  // Locally and in GitHub Actions, download and parse the raw CSV from CAIB.
  if (process.env.VERCEL) {
    await mainFromGithub();
  } else {
    await mainFromCaib();
  }
}

main().catch((err) => {
  console.error("Ingest failed:", err);
  process.exit(1);
});
