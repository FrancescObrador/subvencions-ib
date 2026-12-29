import { test } from "node:test";
import assert from "node:assert/strict";
import { anonymize, ANONYMOUS_ID, isValidLegalEntityNif, sanitizeHttpUrl } from "../scripts/anonymize.mjs";

const row = (beneficiari_nif, bases_reguladores = "https://www.caib.es/bases") => ({
  beneficiari_nif,
  beneficiari_nom: "NOM ORIGINAL",
  codi_concessio: "SB1",
  convocatoria: "C",
  bases_reguladores,
  import_concedit: 5,
  year: 2025,
});

test("natural persons, E/J entities, malformed and bad-checksum NIFs are anonymized", () => {
  for (const nif of [
    "***1234**",
    "****1234*",
    "12345678Z",
    "X1234567L",
    "",
    "B123",
    "???",
    "E12345674", // Comunitat de Béns
    "J12345674", // Societat Civil
    "B12345678", // Invalid Mod-10 checksum
    "B1234567E", // B requires numeric control char
    "P07000000", // P requires letter control char
    "B00000000", // All-zero placeholder CIF (passes Mod-10 by coincidence)
    "A00000000",
    "P0000000J",
    null,
    undefined,
    12345678,
  ]) {
    const out = anonymize(row(nif));
    assert.equal(out.beneficiari_nif, ANONYMOUS_ID, `expected anonymization for ${String(nif)}`);
    assert.equal(JSON.stringify(out).includes("ORIGINAL"), false);
    assert.equal(out.codi_concessio, "");
    assert.equal(out.import_concedit, 5);
    assert.deepEqual(anonymize(out), out);
  }
});

test("valid legal entities with Mod-10 checksum are kept and normalized", () => {
  const valid = [
    ["B12345674", "B12345674"],
    ["b-12345674", "B12345674"],
    ["G12345674", "G12345674"],
    ["P0700000C", "P0700000C"],
    ["S0711001H", "S0711001H"],
  ];
  for (const [input, expected] of valid) {
    assert.equal(isValidLegalEntityNif(input), true, `expected valid NIF: ${input}`);
    const out = anonymize(row(input));
    assert.equal(out.beneficiari_nif, expected);
    assert.equal(out.beneficiari_nom, "NOM ORIGINAL");
    assert.equal(out.codi_concessio, "SB1");
  }
});

test("suppressed NIFs are anonymized (including unicode dash variants)", () => {
  const suppressed = new Set(["B12345674"]);
  const out = anonymize(row("b-12345674"), suppressed);
  assert.equal(out.beneficiari_nif, ANONYMOUS_ID);
  assert.equal(out.codi_concessio, "");

  const outUnicode = anonymize(row("b\u201312345674"), suppressed);
  assert.equal(outUnicode.beneficiari_nif, ANONYMOUS_ID);
  assert.equal(outUnicode.codi_concessio, "");
});

test("bases_reguladores strips file://, javascript:, data: and credentialed URLs", () => {
  const badUrls = [
    "file:///C:/Users/e12345678z/Downloads/bases.pdf",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "https://user:pass@www.caib.es/bases",
    "/relative/path",
    "https://www.caib.es/\nfoo",
  ];
  for (const bad of badUrls) {
    assert.equal(sanitizeHttpUrl(bad), "", `expected empty for ${bad}`);
    assert.equal(anonymize(row("B12345674", bad)).bases_reguladores, "");
    assert.equal(anonymize(row("12345678Z", bad)).bases_reguladores, "");
  }
  assert.equal(
    anonymize(row("B12345674", "https://www.caib.es/boib/bases.pdf")).bases_reguladores,
    "https://www.caib.es/boib/bases.pdf"
  );
});
