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

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const CAIB_CSV_URL =
  "https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e/resource/3b7c5819-57ec-47fe-8594-d3a0a1985e49/download/concessions_subvencions_ca.csv";

const OUTPUT_DIR = join(ROOT, "data", "caib");
const OUTPUT_PATH = join(OUTPUT_DIR, "subvencions.json");

/** Download a URL and return the full body as a Buffer */
function download(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith("https") ? https : http;
    const req = protocol.get(url, { timeout: 120000 }, (res) => {
      // Handle redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        console.log(`Redirecting to: ${res.headers.location}`);
        return download(res.headers.location).then(resolve, reject);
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

async function main() {
  console.log("CAIB Subvencions Ingest");
  console.log("=======================");
  console.log(`Source: ${CAIB_CSV_URL}`);
  console.log("Downloading CSV...");

  const startTime = Date.now();
  const buffer = await download(CAIB_CSV_URL);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `Downloaded ${(buffer.length / 1024 / 1024).toFixed(1)} MB in ${elapsed}s`
  );

  const text = buffer.toString("utf-8");
  const lines = text.split(/\r?\n/);
  console.log(`Total lines (including header): ${lines.length}`);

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

  // Ensure output directory exists
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // Write JSON
  console.log(`\nWriting to: ${OUTPUT_PATH}`);
  writeFileSync(OUTPUT_PATH, JSON.stringify(subvencions), "utf-8");

  const stat = statSync(OUTPUT_PATH);
  console.log(
    `File size: ${(stat.size / 1024 / 1024).toFixed(2)} MB`
  );
  console.log("Done.");
}

main().catch((err) => {
  console.error("Ingest failed:", err);
  process.exit(1);
});
