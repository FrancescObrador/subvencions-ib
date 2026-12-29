// Run: pnpm test  (zero npm dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SRC = new URL("../src/", import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) {
      const target = `${SRC}${spec.slice(2)}`;
      return next(target.endsWith(".mjs") ? target : `${target}.ts`, ctx);
    }
    if (spec.startsWith("./") && ctx.parentURL?.startsWith(SRC)) {
      return next(spec.endsWith(".mjs") ? spec : `${spec}.ts`, ctx);
    }
    return next(spec, ctx);
  },
});

const utils = await import(`${SRC}lib/utils.ts`);
const reqUtils = await import(`${SRC}lib/request-utils.ts`);
const search = await import(`${SRC}lib/search.ts`);
const jsonld = await import(`${SRC}lib/seo/jsonld.ts`);
const constants = await import(`${SRC}config/constants.ts`);
const { anonymize, ANONYMOUS_ID, ALLOWED_KEYS } = await import(`${SRC}lib/anonymize.mjs`);

function walkSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSourceFiles(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test("sanitizeHttpUrl / getPublicationUrl / getSafeBormePdfUrl reject unsafe URLs", () => {
  const bad = [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///C:/Users/e12345678z/Downloads/doc.pdf",
    "vbscript:msgbox(1)",
    "https://user:pass@www.caib.es/doc",
    "https://www.caib.es/\nfoo",
    "/relative/path",
    "",
    null,
    undefined,
  ];
  for (const url of bad) {
    assert.equal(utils.sanitizeHttpUrl(url), null, `expected null for ${String(url)}`);
    assert.equal(utils.getPublicationUrl(url ?? undefined), null);
    assert.equal(utils.getSafeBormePdfUrl(url), null);
  }
  assert.equal(
    utils.getPublicationUrl("https://www.caib.es/eboibfront/"),
    "https://www.caib.es/eboibfront/"
  );
  assert.equal(utils.getSafeBormePdfUrl("http://www.boe.es/borme/test.pdf"), null);
  assert.equal(utils.getSafeBormePdfUrl("https://evil.example/borme/test.pdf"), null);
  assert.equal(utils.getSafeBormePdfUrl("https://evilboe.es/borme/test.pdf"), null);
  assert.equal(utils.getSafeBormePdfUrl("https://www.boe.es:8443/borme/test.pdf"), null);
  assert.equal(
    utils.getSafeBormePdfUrl("https://www.boe.es/borme/test.pdf"),
    "https://www.boe.es/borme/test.pdf"
  );
  assert.equal(
    utils.getSafeBormePdfUrl("https://boe.es/borme/test.pdf"),
    "https://boe.es/borme/test.pdf"
  );
});

test("safeJsonLd escapes HTML/script breakout characters and round-trips", () => {
  const payload = { name: "</script><script>alert(1)</script>&>" };
  const serialized = jsonld.safeJsonLd(payload);
  assert.equal(serialized.includes("<"), false);
  assert.equal(serialized.includes(">"), false);
  assert.equal(serialized.includes("&"), false);
  assert.equal(serialized.includes("\\u003c"), true);
  assert.equal(serialized.includes("\\u003e"), true);
  assert.equal(serialized.includes("\\u0026"), true);
  assert.deepEqual(JSON.parse(serialized), payload);
});

test("isPersonPagesEnabled is strictly opt-in for exact 'true'", () => {
  const prev = process.env.ENABLE_BORME_PERSON_PAGES;
  try {
    delete process.env.ENABLE_BORME_PERSON_PAGES;
    assert.equal(constants.isPersonPagesEnabled(), false);
    for (const val of ["", "false", "1", "TRUE", "True", " true "]) {
      process.env.ENABLE_BORME_PERSON_PAGES = val;
      assert.equal(constants.isPersonPagesEnabled(), false, `expected false for "${val}"`);
    }
    process.env.ENABLE_BORME_PERSON_PAGES = "true";
    assert.equal(constants.isPersonPagesEnabled(), true);
  } finally {
    if (prev === undefined) delete process.env.ENABLE_BORME_PERSON_PAGES;
    else process.env.ENABLE_BORME_PERSON_PAGES = prev;
  }
});

test("anonymize strips unexpected keys and handles null/primitive inputs safely", () => {
  const withExtras = anonymize({
    departament: "Dept",
    convocatoria: "Conv",
    bases_reguladores: "https://www.caib.es/ok",
    codi_concessio: "SB1",
    data_concessio: "2025-01-01",
    beneficiari_nif: "B12345674",
    beneficiari_nom: "Entitat SL",
    import_concedit: 100,
    instrument: "Subvenció",
    year: 2025,
    raw_nom: "SECRET",
    original_nif: "12345678Z",
  });
  assert.deepEqual(Object.keys(withExtras).sort(), [...ALLOWED_KEYS].sort());
  assert.equal("raw_nom" in withExtras, false);
  assert.equal("original_nif" in withExtras, false);

  for (const bad of [null, undefined, "str", 42]) {
    const out = anonymize(bad);
    assert.equal(out.beneficiari_nif, ANONYMOUS_ID);
    assert.equal(out.codi_concessio, "");
    assert.deepEqual(Object.keys(out).sort(), [...ALLOWED_KEYS].sort());
  }
});

test("csvEscape neutralizes formula injection and quotes CR/LF/commas", () => {
  assert.equal(reqUtils.csvEscape("=1+1"), "'=1+1");
  assert.equal(reqUtils.csvEscape("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(reqUtils.csvEscape("-1+1"), "'-1+1");
  assert.equal(reqUtils.csvEscape("@cmd"), "'@cmd");
  assert.equal(reqUtils.csvEscape("|cmd"), "'|cmd");
  assert.equal(reqUtils.csvEscape(" |cmd"), "' |cmd");
  assert.equal(reqUtils.csvEscape("  =HYPERLINK(\"x\")"), "\"'  =HYPERLINK(\"\"x\"\")\"");
  assert.equal(reqUtils.csvEscape("\tHYPERLINK(\"x\")"), "\"'\tHYPERLINK(\"\"x\"\")\"");
  assert.equal(reqUtils.csvEscape("\t123"), "'\t123");
  assert.equal(reqUtils.csvEscape("\r-123"), "\"'\r-123\"");
  assert.equal(reqUtils.csvEscape("\u0000-123"), "'\u0000-123");
  assert.equal(reqUtils.csvEscape("\u007f=1+1"), "'\u007f=1+1");
  assert.equal(reqUtils.csvEscape("\u200b=1+1"), "'\u200b=1+1");
  assert.equal(reqUtils.csvEscape("\ufeff=1+1"), "'\ufeff=1+1");
  assert.equal(reqUtils.csvEscape("\rcmd"), "\"'\rcmd\"");
  assert.equal(reqUtils.csvEscape("\n=1+1"), "\"'\n=1+1\"");
  assert.equal(reqUtils.csvEscape("a\rb"), "\"a\rb\"");
  // Non-finite numbers produce empty cell; plain signed numbers remain unprefixed.
  assert.equal(reqUtils.csvEscape(NaN), "");
  assert.equal(reqUtils.csvEscape(Infinity), "");
  assert.equal(reqUtils.csvEscape(-Infinity), "");
  assert.equal(reqUtils.csvEscape("-123.45"), "-123.45");
  assert.equal(reqUtils.csvEscape(42), "42");
});

test("request parameter helpers reject malformed, prototype and out-of-range inputs", () => {
  assert.equal(reqUtils.safeDecodeURIComponent("%E0%A4%A"), null);
  assert.equal(reqUtils.safeDecodeURIComponent("%ZZ"), null);
  assert.equal(reqUtils.safeDecodeURIComponent("foo%00bar"), null);
  assert.equal(reqUtils.safeDecodeURIComponent("foo%0Abar"), null);
  assert.equal(reqUtils.safeDecodeURIComponent("Palma%20de%20Mallorca"), "Palma de Mallorca");

  assert.equal(reqUtils.firstParam(["first", "second"]), "first");
  assert.equal(reqUtils.firstParam(undefined), "");

  assert.equal(reqUtils.parseSafePage("-1"), 1);
  assert.equal(reqUtils.parseSafePage("0"), 1);
  assert.equal(reqUtils.parseSafePage("abc"), 1);
  assert.equal(reqUtils.parseSafePage(["3", "9"]), 3);
  assert.equal(reqUtils.parseSafePage("999999", 500), 500);

  assert.equal(reqUtils.parseSafeLimit("-5", 50, 100), 50);
  assert.equal(reqUtils.parseSafeLimit("999", 50, 100), 100);
  assert.equal(reqUtils.parseSafeLimit("25", 50, 100), 25);

  const map = { "date-desc": "ok" };
  assert.equal(reqUtils.pickFromRecord(map, "date-desc"), "ok");
  assert.equal(reqUtils.pickFromRecord(map, "toString"), undefined);
  assert.equal(reqUtils.pickFromRecord(map, "constructor"), undefined);
  assert.equal(reqUtils.pickFromRecord(map, "__proto__"), undefined);
});

test("searchTokens and searchMatcher bound huge queries", () => {
  const huge = Array.from({ length: 500 }, (_, i) => `word${i}`).join(" ") + " " + "x".repeat(10000);
  const tokens = search.searchTokens(huge);
  assert.ok(tokens.length <= 6);
  const matcher = search.searchMatcher(huge);
  assert.equal(matcher(tokens.join(" ")), true);
});

test("BORME SQLite FTS5 quoted tokens and escaped LIKE fallback behave safely", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE person_summary (
        person_name TEXT PRIMARY KEY,
        person_name_norm TEXT,
        num_companies INTEGER,
        num_companies_with_nif INTEGER,
        active_spans INTEGER,
        total_spans INTEGER
      );
      CREATE VIRTUAL TABLE person_summary_fts USING fts5(person_name_norm, content='person_summary', content_rowid='rowid');
      INSERT INTO person_summary VALUES
        ('ANDREU NOTA, PERE', 'ANDREU NOTA PERE', 2, 2, 1, 2),
        ('GARCIA%LOPEZ_TEST', 'GARCIA%LOPEZ_TEST', 1, 1, 1, 1),
        ('NORMAL, JOAN', 'NORMAL JOAN', 1, 1, 1, 1);
      INSERT INTO person_summary_fts(rowid, person_name_norm) SELECT rowid, person_name_norm FROM person_summary;
    `);

    for (const term of ["AND", "NOT", "OR", "NEAR"]) {
      const stmt = db.prepare(`
        SELECT p.person_name
        FROM person_summary p
        JOIN person_summary_fts f ON f.rowid = p.rowid
        WHERE person_summary_fts MATCH ?
      `);
      assert.doesNotThrow(() => stmt.all(`"${term}"*`));
    }

    const escapedLike = db.prepare(`
      SELECT person_name,
             CASE WHEN upper(p_name) LIKE upper(?) ESCAPE '\\' THEN 1 ELSE 0 END AS ordered_match
      FROM (SELECT *, person_name AS p_name FROM person_summary)
      WHERE upper(person_name) LIKE upper(?) ESCAPE '\\'
    `);
    const rows = escapedLike.all("%\\%LOPEZ\\_%", "%\\%LOPEZ\\_%");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].person_name, "GARCIA%LOPEZ_TEST");
    assert.equal(escapedLike.all("%\\%%", "%\\%%").length, 1);
  } finally {
    db.close();
  }
});

test("static security invariants hold across config, CI workflow, source and repo hygiene", () => {
  const nextConfig = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf-8");
  assert.match(nextConfig, /poweredByHeader:\s*false/);
  assert.match(nextConfig, /Strict-Transport-Security/);
  assert.match(nextConfig, /Content-Security-Policy/);
  assert.match(nextConfig, /default-src 'self'/);
  assert.match(nextConfig, /script-src 'self'/);
  assert.match(nextConfig, /object-src 'none'/);
  assert.match(nextConfig, /frame-ancestors 'self'/);
  assert.match(nextConfig, /upgrade-insecure-requests/);
  assert.match(nextConfig, /X-Content-Type-Options/);
  assert.match(nextConfig, /X-Frame-Options/);
  assert.equal(nextConfig.includes("./data/caib/*.json"), false);
  assert.match(nextConfig, /\.\/data\/caib\/subvencions\.json/);

  const srcFiles = walkSourceFiles(path.join(ROOT, "src"));
  for (const file of srcFiles) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    const content = fs.readFileSync(file, "utf-8");
    if (rel !== "src/lib/request-utils.ts") {
      assert.equal(/\bdecodeURIComponent\(/.test(content), false, `unguarded decodeURIComponent in ${rel}`);
      assert.equal(/function\s+csvEscape\s*\(/.test(content), false, `duplicate csvEscape in ${rel}`);
    }
    if (/href=\{\s*span\.source_pdf\s*\}/.test(content)) {
      assert.fail(`raw source_pdf href in ${rel}`);
    }
    if (/href=\{\s*person\.sourcePdf\s*\}/.test(content)) {
      assert.match(content, /getSafeBormePdfUrl\(/, `unsanitized person.sourcePdf href in ${rel}`);
    }
    assert.equal(/SORT_MAP\[(?!["'])/.test(content), false, `dynamic SORT_MAP indexing in ${rel}`);
    if (content.includes("dangerouslySetInnerHTML")) {
      assert.match(content, /safeJsonLd\(/, `dangerouslySetInnerHTML without safeJsonLd in ${rel}`);
    }
  }

  const organPage = fs.readFileSync(path.join(ROOT, "src/app/organismes/[id]/page.tsx"), "utf-8");
  assert.equal(/\bonClick=/.test(organPage), false, "Server Component must not contain onClick");

  // GitHub Actions CI/CD hardening checks
  const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/ingest.yml"), "utf-8");
  assert.match(workflow, /^permissions:\s*\{\}/m);
  assert.match(workflow, /persist-credentials:\s*false/);
  assert.match(workflow, /timeout-minutes:\s*\d+/);
  assert.match(workflow, /concurrency:/);
  assert.match(workflow, /verify-dataset\.mjs/);
  assert.match(workflow, /fail_on_unmatched_files:\s*true/);
  assert.equal(/pnpm install/.test(workflow), false);
  const usesMatches = [...workflow.matchAll(/uses:\s*([^\s#]+)/g)];
  assert.ok(usesMatches.length >= 3);
  for (const m of usesMatches) {
    assert.match(m[1], /@[0-9a-f]{40}$/, `action must be pinned to 40-char SHA: ${m[1]}`);
  }

  // Repo hygiene checks
  for (const forbidden of [
    "data/caib/contracts-historic.json",
    "package-lock.json",
    "packages/contractes-cli",
    "scripts/ingest-historic.mjs",
    "src/lib/company-identity.ts",
    "src/lib/csv.ts",
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, forbidden)), false, `should not exist: ${forbidden}`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
  assert.equal(pkg.dependencies?.["better-sqlite3"], undefined);
  assert.equal(pkg.devDependencies?.["better-sqlite3"], undefined);
});
