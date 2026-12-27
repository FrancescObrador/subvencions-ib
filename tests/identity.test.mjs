// Run: pnpm test  (synthetic data only, no framework)
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SRC = new URL("../src/", import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(`${SRC}${spec.slice(2)}.ts`, ctx);
    if (spec.startsWith("./") && ctx.parentURL?.startsWith(SRC)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});

const row = (nif, nom, amount, departament = "Conselleria A") => ({
  departament, convocatoria: "C", bases_reguladores: "", codi_concessio: "X",
  data_concessio: "2025-01-01", beneficiari_nif: nif, beneficiari_nom: nom,
  import_concedit: amount, instrument: "I", year: 2025,
});
const dir = mkdtempSync(join(tmpdir(), "subvencions-"));
mkdirSync(join(dir, "data/caib"), { recursive: true });
writeFileSync(join(dir, "data/caib/subvencions.json"), JSON.stringify([
  row("****1234*", "Persona U", 10),
  row("****1234*", "PERSONA  U", 5),
  row("****1234*", "Persona Dos", 100, "Conselleria C"),
  row("****9999*", "Persona Sola", 7),
  row("***5678**", "Persona Tres", 20),
  row("***5678**", "Persona Quatre", 30),
  row("B00000001", "Empresa SL", 1),
  row("B00000001", "Empresa, S.L.", 2, "Conselleria A i B"),
  row("", "Sense Nif", 3),
  row("ANONIMITZAT", "Persones físiques (anonimitzat)", 9999, "Conselleria D"),
]));
process.chdir(dir);
const api = await import(`${SRC}lib/api.ts`);

test("people sharing a masked NIF are not merged", async () => {
  assert.equal(await api.fetchUniqueBeneficiaris(), 7);
  assert.equal(await api.fetchBeneficiariSubvencionsCount("***5678**", "Persona Tres"), 1);
  const { beneficiari } = await api.fetchBeneficiariDetail("****1234*", "Persona U");
  assert.deepEqual([beneficiari.beneficiari_nom, beneficiari.total], ["Persona U", "15"]);
  assert.equal(await api.fetchBeneficiariSubvencionsCount("****1234*", "Persona Dos"), 1);
  assert.equal(await api.fetchSubvencionsCount({ nif: "****1234*", beneficiari_nom: "Persona U" }), 2);
});

test("ambiguous or unknown masked NIFs never show somebody else", async () => {
  assert.equal(await api.fetchBeneficiariSubvencionsCount("****1234*"), 0);
  assert.equal(await api.fetchSubvencionsCount({ nif: "****1234*", departament: "Conselleria C" }), 0);
  assert.equal(await api.fetchBeneficiariSubvencionsCount("****0000*", "Persona"), 0);
  assert.equal(await api.fetchBeneficiariSubvencionsCount("****9999*"), 1);
  assert.deepEqual(await api.fetchBeneficiariIdsPage(0, 10), ["B00000001", "NOM:Sense Nif"]);
});

test("a full NIF keeps every spelling of the name, and departament filter accepts partial text", async () => {
  assert.equal(await api.fetchSubvencionsCount({ nif: "B00000001", beneficiari_nom: "Empresa SL" }), 2);
  assert.equal(await api.fetchSubvencionsCount({ nif: "NOM:Sense Nif" }), 1);
  assert.equal(await api.fetchSubvencionsCount({ departament: "Conselleria A" }), 7);
  assert.equal(await api.fetchSubvencionsCount({ departament: "a i b" }), 1);
});

test("anonymized rows count in totals but are not a beneficiari", async () => {
  assert.equal(await api.fetchTotalSubvencions(), 10);
  assert.equal(await api.fetchBeneficiarisCount(), 7);
  assert.notEqual((await api.fetchTopBeneficiaris(1))[0].beneficiari_nif, "ANONIMITZAT");
  assert.notEqual((await api.fetchBeneficiaris(0, 1))[0].beneficiari_nif, "ANONIMITZAT");
  assert.deepEqual(await api.fetchOrganTopBeneficiaris("Conselleria D", 5), []);
});

test("search ignores accents, case and word order", async () => {
  const { searchMatcher } = await import(`${SRC}lib/search.ts`);
  assert.equal(searchMatcher("balears educacio")("Conselleria d'Educació", "Illes Balears"), true);
  assert.equal(searchMatcher("COLLEGI")("Col·legi públic"), true);
  assert.equal(searchMatcher("educació sanitat")("Conselleria d'Educació"), false);
  assert.equal(await api.fetchSubvencionsCount({ search: "sola persóna" }), 1);
  assert.equal(await api.fetchBeneficiarisCount("sl empresa"), 1);
});
