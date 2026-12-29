import { readFileSync } from "fs";
import { join } from "path";
import { anonymize } from "./anonymize.mjs";

export interface CaibSubvencio {
  departament: string;
  convocatoria: string;
  bases_reguladores: string;
  codi_concessio: string;
  data_concessio: string;
  beneficiari_nif: string;
  beneficiari_nom: string;
  import_concedit: number;
  instrument: string;
  year: number;
}

let _cache: CaibSubvencio[] | null = null;

function toSafeSubvencio(row: unknown): CaibSubvencio | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const amount = typeof r.import_concedit === "number" ? r.import_concedit : NaN;
  const year = typeof r.year === "number" ? r.year : NaN;
  if (!Number.isFinite(amount) || !(amount > 0)) return null;
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return null;

  // Strictly project to the 10 known fields before defensive anonymization.
  const projected = {
    departament: typeof r.departament === "string" ? r.departament : "",
    convocatoria: typeof r.convocatoria === "string" ? r.convocatoria : "",
    bases_reguladores: typeof r.bases_reguladores === "string" ? r.bases_reguladores : "",
    codi_concessio: typeof r.codi_concessio === "string" ? r.codi_concessio : "",
    data_concessio: typeof r.data_concessio === "string" ? r.data_concessio : "",
    beneficiari_nif: typeof r.beneficiari_nif === "string" ? r.beneficiari_nif : "",
    beneficiari_nom: typeof r.beneficiari_nom === "string" ? r.beneficiari_nom : "",
    import_concedit: amount,
    instrument: typeof r.instrument === "string" ? r.instrument : "",
    year,
  };
  return anonymize(projected) as unknown as CaibSubvencio;
}

export function getSubvencions(): CaibSubvencio[] {
  if (_cache) return _cache;

  const data: CaibSubvencio[] = [];
  try {
    const path = join(process.cwd(), "data", "caib", "subvencions.json");
    const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
    if (Array.isArray(parsed)) {
      for (const row of parsed) {
        const clean = toSafeSubvencio(row);
        if (clean) data.push(clean);
      }
    }
  } catch {
    console.warn("CAIB subvencions data not found. Run: pnpm ingest");
  }

  _cache = data;
  return _cache;
}
