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

const row = (nif, nom, amount, departament = "Conselleria A", bases = "") => ({
  departament, convocatoria: "C", bases_reguladores: bases, codi_concessio: "X",
  data_concessio: "2025-01-01", beneficiari_nif: nif, beneficiari_nom: nom,
  import_concedit: amount, instrument: "I", year: 2025,
});

// Valid non-zero Spanish Mod-10 entity CIFs for synthetic testing
const CIF_1 = "B07000003";
const CIF_2 = "B12345674";

const dir = mkdtempSync(join(tmpdir(), "subvencions-"));
mkdirSync(join(dir, "data/caib"), { recursive: true });
writeFileSync(join(dir, "data/caib/subvencions.json"), JSON.stringify([
  row("****1234*", "Persona U", 10, "Conselleria A", "file:///C:/Users/test/bases.pdf"),
  row("****1234*", "Persona Dos", 100, "Conselleria C"),
  row("E12345674", "Joan Soler CB", 50, "Conselleria A"),
  row("J12345674", "Maria Pons SC", 25, "Conselleria A"),
  row(CIF_1, "Empresa SL", 1, "Conselleria A", "https://www.caib.es/ok"),
  row(CIF_1, "Empresa, S.L.", 2, "Conselleria A i B"),
  row(CIF_2, "Fundacio Prova", 40, "Servei F"),
  row("", "Sense Nif", 3, "Conselleria A"),
  row("ANONIMITZAT", "Persones físiques (anonimitzat)", 9999, "Conselleria D"),
]));
process.chdir(dir);
const api = await import(`${SRC}lib/api.ts`);
const idMod = await import(`${SRC}lib/beneficiari-identity.ts`);

test("caib-data defensively anonymizes raw non-legal rows and strips file:// URLs", async () => {
  assert.equal(await api.fetchTotalSubvencions(), 9);
  assert.equal(await api.fetchUniqueBeneficiaris(), 2);
  assert.equal(await api.fetchBeneficiarisCount(), 2);
  assert.deepEqual(await api.fetchBeneficiariIdsPage(0, 10), [CIF_1, CIF_2]);

  // E/J, masked and empty NIF rows never leak names
  const maskedRows = await api.fetchSubvencions({ departament: "Conselleria A" });
  const leaked = maskedRows.some((r) =>
    ["Persona U", "Joan Soler CB", "Maria Pons SC", "Sense Nif"].includes(r.beneficiari_nom)
  );
  assert.equal(leaked, false);
  const hasFileUrl = maskedRows.some((r) => r.bases_reguladores.includes("file://"));
  assert.equal(hasFileUrl, false);
});

test("masked identity helper keeps people sharing a masked NIF separate", () => {
  assert.notEqual(
    idMod.buildBeneficiariIdentityKey("****1234*", "Persona U"),
    idMod.buildBeneficiariIdentityKey("****1234*", "Persona Dos")
  );
  assert.equal(
    idMod.buildBeneficiariIdentityKey("****1234*", "Persona  U"),
    idMod.buildBeneficiariIdentityKey("****1234*", "persona u")
  );
  assert.equal(
    idMod.buildBeneficiariHref("****1234*", "Persona U"),
    `/beneficiaris/${encodeURIComponent("****1234*")}?name=${encodeURIComponent("Persona U")}`
  );
});

test("a full legal NIF keeps every spelling of the name, and departament filter accepts partial text", async () => {
  assert.equal(await api.fetchSubvencionsCount({ nif: CIF_1, beneficiari_nom: "Empresa SL" }), 2);
  assert.equal(await api.fetchSubvencionsCount({ departament: "Conselleria A" }), 5);
  assert.equal(await api.fetchSubvencionsCount({ departament: "a i b" }), 1);
});

test("anonymized rows count in totals but are not a beneficiari", async () => {
  assert.equal(await api.fetchTotalSubvencions(), 9);
  assert.equal(await api.fetchBeneficiarisCount(), 2);
  assert.notEqual((await api.fetchTopBeneficiaris(1))[0].beneficiari_nif, "ANONIMITZAT");
  assert.notEqual((await api.fetchBeneficiaris(0, 1))[0].beneficiari_nif, "ANONIMITZAT");
  assert.deepEqual(await api.fetchOrganTopBeneficiaris("Conselleria D", 5), []);
});

test("search ignores accents, case and word order", async () => {
  const { searchMatcher } = await import(`${SRC}lib/search.ts`);
  assert.equal(searchMatcher("balears educacio")("Conselleria d'Educació", "Illes Balears"), true);
  assert.equal(searchMatcher("COLLEGI")("Col·legi públic"), true);
  assert.equal(searchMatcher("educació sanitat")("Conselleria d'Educació"), false);
  assert.equal(await api.fetchSubvencionsCount({ search: "fundació prova" }), 1);
  assert.equal(await api.fetchBeneficiarisCount("sl empresa"), 1);
});

test("ANONIMITZAT and non-existent entities cannot leak data via beneficiari/organ APIs", async () => {
  assert.deepEqual(await api.fetchSubvencionsByBeneficiaris({ nifs: ["ANONIMITZAT"] }), []);
  assert.equal(await api.fetchSubvencionsByBeneficiarisCount({ nifs: ["ANONIMITZAT"] }), 0);
  assert.deepEqual(await api.fetchSubvencionsByBeneficiarisSummary({ nifs: ["ANONIMITZAT"] }), {
    total: 0,
    totalAmount: 0,
  });

  const missingOrgan = await api.fetchOrganDetail("__NONEXISTENT_ORGAN__");
  assert.equal(missingOrgan.organ.num_subvencions, "0");

  const missingBen = await api.fetchBeneficiariDetail("__NONEXISTENT_BENEFICIARI__");
  assert.equal(missingBen.beneficiari.num_subvencions, "0");

  const anonBen = await api.fetchBeneficiariDetail("ANONIMITZAT");
  assert.notEqual(anonBen.beneficiari.beneficiari_nom, "Persona U");
  assert.notEqual(anonBen.beneficiari.beneficiari_nom, "Joan Soler CB");
});
