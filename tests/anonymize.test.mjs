import { test } from "node:test";
import assert from "node:assert/strict";
import { anonymize, ANONYMOUS_ID } from "../scripts/anonymize.mjs";

const row = (beneficiari_nif) => ({
  beneficiari_nif, beneficiari_nom: "NOM ORIGINAL", codi_concessio: "SB1", convocatoria: "C", import_concedit: 5,
});

test("natural persons lose name, NIF and grant code, but keep the amount", () => {
  for (const nif of ["***1234**", "****1234*", "12345678Z", "X1234567L", "", "B123", "???"]) {
    const out = anonymize(row(nif));
    assert.equal(out.beneficiari_nif, ANONYMOUS_ID);
    assert.equal(JSON.stringify(out).includes("ORIGINAL"), false);
    assert.equal(out.codi_concessio, "");
    assert.equal(out.import_concedit, 5);
    assert.deepEqual(anonymize(out), out);
  }
});

test("legal entities are kept", () => {
  for (const nif of ["B12345678", "G12345678", "P0700000A", "S0711001H", "E12345678"]) {
    assert.deepEqual(anonymize(row(nif)), row(nif));
  }
});
