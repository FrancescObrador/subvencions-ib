#!/usr/bin/env node
/**
 * CAIB Subvencions Ingest Script
 *
 * Downloads the CAIB public subsidies CSV and saves a cleaned, anonymized
 * JSON file (plus SHA-256 digest) to data/caib/subvencions.json.
 *
 * Usage: node scripts/ingest.mjs
 *        pnpm ingest
 */

import { mkdirSync, writeFileSync, statSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createHash, timingSafeEqual } from "crypto";
import https from "https";
import { anonymize } from "./anonymize.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const CAIB_CSV_URL =
  "https://intranet.caib.es/opendatacataleg/files/dataset/transparencia/TRA__concessions_subvencions_ca.csv";
const CAIB_ALLOWED_HOSTS = ["intranet.caib.es", "caib.es", "*.caib.es"];

// On Vercel, download the pre-built JSON from GitHub Releases instead of
// fetching + parsing the raw CSV from the CAIB server (which is unreliable
// from Vercel's network).
const GITHUB_JSON_URL =
  "https://github.com/FrancescObrador/subvencions-ib/releases/download/data-latest/subvencions.json";
const GITHUB_SHA256_URL =
  "https://github.com/FrancescObrador/subvencions-ib/releases/download/data-latest/subvencions.json.sha256";
const GITHUB_ALLOWED_HOSTS = [
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
];

const MAX_REDIRECTS = 5;
const MAX_BYTES = 150 * 1024 * 1024; // 150 MB safety ceiling
const IDLE_TIMEOUT_MS = 120_000;
const TOTAL_TIMEOUT_MS = 180_000;

function redactUrl(raw) {
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "<invalid-url>";
  }
}

const OUTPUT_DIR = join(ROOT, "data", "caib");
const OUTPUT_PATH = join(OUTPUT_DIR, "subvencions.json");
const SHA256_PATH = join(OUTPUT_DIR, "subvencions.json.sha256");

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

function isAllowedHttpsUrl(raw, allowedHosts) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.port !== "" && parsed.port !== "443") return false;
    if (parsed.username !== "" || parsed.password !== "") return false;
    const host = parsed.hostname.toLowerCase();
    return allowedHosts.some((allowed) => {
      const target = allowed.toLowerCase();
      if (target.startsWith("*.")) {
        const suffix = target.slice(1);
        return host.endsWith(suffix) && host.length > suffix.length;
      }
      return host === target;
    });
  } catch {
    return false;
  }
}

/** Download an allowlisted HTTPS URL with redirect, timeout and size caps. */
function download(url, allowedHosts, redirectCount = 0, accept = "text/csv,text/plain,*/*", deadlineMs = Date.now() + TOTAL_TIMEOUT_MS) {
  if (redirectCount > MAX_REDIRECTS) {
    const err = new Error("Too many redirects");
    err.noRetry = true;
    return Promise.reject(err);
  }
  if (!isAllowedHttpsUrl(url, allowedHosts)) {
    const err = new Error(`Blocked disallowed URL: ${redactUrl(url)}`);
    err.noRetry = true;
    return Promise.reject(err);
  }
  const remainingMs = deadlineMs - Date.now();
  if (remainingMs <= 0) {
    return Promise.reject(new Error("Total download timeout exceeded"));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let activeRes = null;
    const totalTimer = setTimeout(() => {
      if (activeRes) activeRes.destroy();
      req.destroy();
      done(reject, new Error("Total download timeout exceeded"));
    }, remainingMs);

    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(totalTimer);
      fn(value);
    };

    const options = {
      timeout: Math.min(IDLE_TIMEOUT_MS, remainingMs),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; subvencions-ib-ingest/1.0)",
        Accept: accept,
      },
    };
    const req = https.get(url, options, (res) => {
      activeRes = res;
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        let nextUrl;
        try {
          nextUrl = new URL(res.headers.location, url).href;
        } catch {
          res.resume();
          const err = new Error("Invalid redirect location");
          err.noRetry = true;
          return done(reject, err);
        }
        res.resume();
        console.log(`Redirecting (${redirectCount + 1}/${MAX_REDIRECTS})...`);
        return download(nextUrl, allowedHosts, redirectCount + 1, accept, deadlineMs).then(
          (buf) => done(resolve, buf),
          (err) => done(reject, err)
        );
      }
      if (status !== 200) {
        res.resume();
        const err = new Error(`HTTP ${status}: ${redactUrl(url)}`);
        err.statusCode = status;
        err.noRetry = status >= 400 && status < 500;
        return done(reject, err);
      }
      const contentLength = parseInt(res.headers["content-length"] || "", 10);
      if (Number.isFinite(contentLength) && contentLength > MAX_BYTES) {
        res.destroy();
        const err = new Error(`Response content-length exceeded max size of ${MAX_BYTES} bytes`);
        err.noRetry = true;
        return done(reject, err);
      }
      const chunks = [];
      let totalBytes = 0;
      res.on("data", (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_BYTES) {
          res.destroy();
          req.destroy();
          const err = new Error(`Response exceeded max size of ${MAX_BYTES} bytes`);
          err.noRetry = true;
          return done(reject, err);
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        if (settled) return;
        done(resolve, Buffer.concat(chunks));
      });
      res.on("error", (err) => done(reject, err));
    });
    req.on("error", (err) => done(reject, err));
    req.on("timeout", () => {
      req.destroy();
      done(reject, new Error("Request timeout"));
    });
  });
}

/** Download with retries */
async function downloadWithRetry(url, allowedHosts, retries = 3, accept) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await download(url, allowedHosts, 0, accept);
    } catch (err) {
      if (attempt === retries || err?.noRetry) throw err;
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
 * low because earlier published releases are smaller.
 */
const MIN_ROWS = 80000;
function assertComplete(rows) {
  if (!Array.isArray(rows) || !(rows.length >= MIN_ROWS)) {
    throw new Error(`Only ${Array.isArray(rows) ? rows.length : 0} rows, expected at least ${MIN_ROWS}`);
  }
}

function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function sanitizeImportedRow(row) {
  if (!row || typeof row !== "object") return null;
  const import_concedit = Number(row.import_concedit);
  const year = Number(row.year);
  if (!Number.isFinite(import_concedit) || !(import_concedit > 0)) return null;
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return null;
  return anonymize({
    departament: typeof row.departament === "string" ? row.departament : "",
    convocatoria: typeof row.convocatoria === "string" ? row.convocatoria : "",
    bases_reguladores: typeof row.bases_reguladores === "string" ? row.bases_reguladores : "",
    codi_concessio: typeof row.codi_concessio === "string" ? row.codi_concessio : "",
    data_concessio: typeof row.data_concessio === "string" ? row.data_concessio : "",
    beneficiari_nif: typeof row.beneficiari_nif === "string" ? row.beneficiari_nif : "",
    beneficiari_nom: typeof row.beneficiari_nom === "string" ? row.beneficiari_nom : "",
    import_concedit,
    instrument: typeof row.instrument === "string" ? row.instrument : "",
    year,
  });
}

async function verifyReleaseChecksum(buffer) {
  const actualHex = sha256Hex(buffer);
  let checksumBuf;
  try {
    checksumBuf = await downloadWithRetry(GITHUB_SHA256_URL, GITHUB_ALLOWED_HOSTS, 2, "text/plain,*/*");
  } catch (err) {
    if (err && err.statusCode === 404 && process.env.REQUIRE_SHA256 !== "1") {
      console.warn(
        "WARNING: subvencions.json.sha256 not found on data-latest yet. " +
        "Run the 'Ingest CAIB Data' GitHub Actions workflow to publish it."
      );
      return;
    }
    throw new Error(`Failed to fetch SHA-256 checksum: ${err instanceof Error ? err.message : String(err)}`);
  }

  const match = checksumBuf.toString("utf-8").trim().match(/^([a-f0-9]{64})(?:\s+|$)/i);
  if (!match) {
    throw new Error("Invalid SHA-256 checksum file format");
  }
  const expectedBuf = Buffer.from(match[1].toLowerCase(), "hex");
  const actualBuf = Buffer.from(actualHex, "hex");
  if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
    throw new Error("SHA-256 verification failed for downloaded subvencions.json");
  }
  console.log("SHA-256 checksum verified.");
}

/** Download pre-built JSON from GitHub Releases and verify + re-anonymize it */
async function mainFromGithub() {
  console.log("CAIB Subvencions Ingest (Vercel mode)");
  console.log("======================================");
  console.log(`Source: ${GITHUB_JSON_URL}`);
  console.log("Downloading pre-built JSON from GitHub Releases...");

  const startTime = Date.now();
  const buffer = await downloadWithRetry(GITHUB_JSON_URL, GITHUB_ALLOWED_HOSTS, 3, "application/json,application/octet-stream,*/*");
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `Downloaded ${(buffer.length / 1024 / 1024).toFixed(1)} MB in ${elapsed}s`
  );

  await verifyReleaseChecksum(buffer);

  const parsed = JSON.parse(buffer.toString("utf-8"));
  if (!Array.isArray(parsed)) {
    throw new Error("Downloaded subvencions.json is not an array");
  }
  const cleaned = [];
  let droppedInvalid = 0;
  for (const row of parsed) {
    const safe = sanitizeImportedRow(row);
    if (safe) cleaned.push(safe);
    else droppedInvalid++;
  }
  assertComplete(cleaned);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(cleaned), "utf-8");

  const stat = statSync(OUTPUT_PATH);
  console.log(`Kept ${cleaned.length.toLocaleString()} rows (dropped ${droppedInvalid} invalid).`);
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
  const buffer = await downloadWithRetry(CAIB_CSV_URL, CAIB_ALLOWED_HOSTS);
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
    if (!Number.isFinite(import_concedit) || !(import_concedit > 0)) {
      skippedNoAmount++;
      continue;
    }

    // Derive year from data_concessio
    const year = extractYear(data_concessio);
    if (!year) {
      skippedParseError++;
      continue;
    }

    subvencions.push(anonymize({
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
    }));
  }

  console.log(`\nParsing results:`);
  console.log(`  Subvencions kept:           ${subvencions.length.toLocaleString()}`);
  console.log(`  Skipped (no identity):      ${skippedNoIdentity.toLocaleString()}`);
  console.log(`  Skipped (zero/no amount):   ${skippedNoAmount.toLocaleString()}`);
  console.log(`  Skipped (parse error):      ${skippedParseError.toLocaleString()}`);

  assertComplete(subvencions);

  // Ensure output directory exists
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // Write JSON + SHA-256 digest
  const payload = Buffer.from(JSON.stringify(subvencions), "utf-8");
  const digest = sha256Hex(payload);
  console.log(`\nWriting to: ${OUTPUT_PATH}`);
  writeFileSync(OUTPUT_PATH, payload);
  writeFileSync(SHA256_PATH, `${digest}  subvencions.json\n`, "utf-8");

  const stat = statSync(OUTPUT_PATH);
  console.log(`File size: ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
  console.log(`SHA-256 written to: ${SHA256_PATH}`);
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
  console.error("Ingest failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
