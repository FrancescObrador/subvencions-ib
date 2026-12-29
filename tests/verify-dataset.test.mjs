// Run: pnpm test  (zero npm dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERIFY_SCRIPT = fileURLToPath(
  new URL("../scripts/verify-dataset.mjs", import.meta.url)
);

const VALID_ENTITY_ROW = {
  departament: "Conselleria A",
  convocatoria: "Convocatoria 2025",
  bases_reguladores: "https://www.caib.es/boib/bases.pdf",
  codi_concessio: "SB001",
  data_concessio: "2025-05-10",
  beneficiari_nif: "B12345674",
  beneficiari_nom: "Entitat de Prova SL",
  import_concedit: 1000,
  instrument: "Subvenció",
  year: 2025,
};

const VALID_ANON_ROW = {
  departament: "Conselleria A",
  convocatoria: "Convocatoria 2025",
  bases_reguladores: "",
  codi_concessio: "",
  data_concessio: "2025-05-10",
  beneficiari_nif: "ANONIMITZAT",
  beneficiari_nom: "Persones físiques (anonimitzat)",
  import_concedit: 500,
  instrument: "Subvenció",
  year: 2025,
};

function runVerifyWithRows(rows) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "verify-test-"));
  const filePath = path.join(dir, "subvencions.json");
  try {
    fs.writeFileSync(filePath, JSON.stringify(rows), "utf-8");
    return spawnSync(process.execPath, [VERIFY_SCRIPT, filePath], {
      encoding: "utf-8",
      timeout: 15000,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("verify-dataset accepts 80,000 valid rows and rejects truncated datasets", () => {
  const rows = new Array(80000);
  for (let i = 0; i < 80000; i += 1) {
    rows[i] = i % 2 === 0 ? VALID_ENTITY_ROW : VALID_ANON_ROW;
  }
  const ok = runVerifyWithRows(rows);
  assert.equal(ok.status, 0, `expected exit 0, stderr: ${ok.stderr}`);

  const tooShort = runVerifyWithRows(rows.slice(0, 100));
  assert.notEqual(tooShort.status, 0);
  assert.match(tooShort.stderr, /Expected array with >= 80000 rows/);
});

test("verify-dataset catches every privacy, schema and integrity violation", () => {
  const baseRows = new Array(80000).fill(VALID_ENTITY_ROW);
  const cases = [
    ["badSchemaKeys", { ...VALID_ENTITY_ROW, raw_nom: "SECRET" }],
    ["nonStringField", { ...VALID_ENTITY_ROW, convocatoria: 123 }],
    ["nonAnonInvalidNif (E)", { ...VALID_ENTITY_ROW, beneficiari_nif: "E12345674" }],
    ["nonAnonInvalidNif (zero CIF)", { ...VALID_ENTITY_ROW, beneficiari_nif: "B00000000" }],
    ["unnormalizedNif", { ...VALID_ENTITY_ROW, beneficiari_nif: "b-12345674" }],
    ["anonWithCode", { ...VALID_ANON_ROW, codi_concessio: "LEAKED" }],
    ["anonWithWrongName", { ...VALID_ANON_ROW, beneficiari_nom: "Nom Real" }],
    ["badBasesUrl", { ...VALID_ENTITY_ROW, bases_reguladores: "file:///C:/Users/u12345/bases.pdf" }],
    ["piiPatternInText (file:// in convocatoria)", { ...VALID_ENTITY_ROW, convocatoria: "veure file:///C:/Users/u12345/doc.pdf" }],
    ["piiPatternInText (masked NIF)", { ...VALID_ENTITY_ROW, beneficiari_nom: "Nom ***1234**" }],
    ["piiPatternInText (unicode-dash DNI)", { ...VALID_ENTITY_ROW, beneficiari_nom: "Ref 12.345.678\u2013Z" }],
    ["controlCharsInText", { ...VALID_ENTITY_ROW, departament: "Conselleria\u0000A" }],
    ["invalidAmount", { ...VALID_ENTITY_ROW, import_concedit: 0 }],
    ["invalidYear", { ...VALID_ENTITY_ROW, year: 1800 }],
  ];

  for (const [label, mutated] of cases) {
    const rows = baseRows.slice();
    rows[0] = mutated;
    const res = runVerifyWithRows(rows);
    assert.notEqual(res.status, 0, `expected failure for ${label}`);
    const counter = label.split(" ")[0];
    assert.match(res.stderr, new RegExp(`${counter}=1`), `expected ${counter}=1 for ${label}, got: ${res.stderr}`);
  }
});
