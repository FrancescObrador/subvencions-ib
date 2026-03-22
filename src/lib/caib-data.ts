import { readFileSync } from "fs";
import { join } from "path";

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

export function getSubvencions(): CaibSubvencio[] {
  if (_cache) return _cache;

  let data: CaibSubvencio[] = [];
  try {
    const path = join(process.cwd(), "data", "caib", "subvencions.json");
    data = JSON.parse(readFileSync(path, "utf-8")) as CaibSubvencio[];
  } catch {
    console.warn("CAIB subvencions data not found. Run: pnpm ingest");
  }

  _cache = data;
  return _cache;
}
