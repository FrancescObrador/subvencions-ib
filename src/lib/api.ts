/**
 * api.ts — CAIB subvencions data access layer
 *
 * All functions load data from the in-memory JSON cache (populated by
 * `scripts/ingest.mjs` via `src/lib/caib-data.ts`) and perform pure
 * JavaScript array operations.  No network requests are made at runtime.
 */

import { getSubvencions, type CaibSubvencio } from "./caib-data";
import type {
  Subvencio,
  BeneficiariAggregation,
  OrganAggregation,
  YearlyAggregation,
  BeneficiariYearAggregation,
  OrganYearAggregation,
  InstrumentAggregation,
  SubvencioFilters,
} from "./types";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import {
  ANONYMOUS_ID,
  buildBeneficiariIdentityKey,
  isMaskedNif,
  normalizeBeneficiariName,
} from "./beneficiari-identity";
import { foldText, searchMatcher, searchTokens } from "./search";

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

export interface BeneficiariSubvencioFilters {
  nifs?: string[];
  names?: string[];
  nifDateWindows?: Array<{ nif: string; dateFrom?: string; dateTo?: string }>;
  page?: number;
  pageSize?: number;
  orderDir?: "ASC" | "DESC";
  departament?: string;
  dateFrom?: string;
  dateTo?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Subvencions that have been granted (have a beneficiari identity and a
 * positive import).
 */
const GRANTED = (s: CaibSubvencio): boolean =>
  (s.beneficiari_nif !== "" || s.beneficiari_nom !== "") &&
  s.import_concedit > 0;

/** Anonymized natural persons share one id, so they are not a beneficiari to rank or count. */
const IDENTIFIED = (s: CaibSubvencio): boolean => s.beneficiari_nif !== ANONYMOUS_ID;

/** Public id: the NIF, or "NOM:<name>" when the source has no NIF. */
const beneficiariId = (s: CaibSubvencio): string =>
  s.beneficiari_nif !== "" ? s.beneficiari_nif : `NOM:${s.beneficiari_nom}`;

/** Beneficiari identity: masked NIFs are shared by different people, so they need the name too. */
const beneficiariKey = (s: CaibSubvencio): string =>
  buildBeneficiariIdentityKey(beneficiariId(s), s.beneficiari_nom);

/**
 * Keep the subvencions of one beneficiari. For a masked NIF the name must match;
 * without a name it only resolves when a single person uses that NIF. For a full
 * NIF the name is ignored, because the source spells it in several ways.
 */
function filterByBeneficiari(
  subvencions: CaibSubvencio[],
  id: string,
  name?: string
): CaibSubvencio[] {
  const rows = subvencions.filter((s) => beneficiariId(s) === id);
  if (!isMaskedNif(id)) return rows;
  if (name) {
    const wanted = normalizeBeneficiariName(name);
    return rows.filter((s) => normalizeBeneficiariName(s.beneficiari_nom) === wanted);
  }
  // Check every subvenció, not just `subvencions`: other filters may hide the second person.
  const sharing = getSubvencions().filter(GRANTED).filter((s) => beneficiariId(s) === id);
  return new Set(sharing.map(beneficiariKey)).size === 1 ? rows : [];
}

// ---------------------------------------------------------------------------
// Module-level lazy caches (invalidated if dataset reference or year changes)
// ---------------------------------------------------------------------------

type BeneficiariGroupMap = Map<
  string,
  {
    key: string;
    beneficiari_nif: string;
    beneficiari_nom: string;
    total: number;
    count: number;
    yearlyMap: Map<number, { total: number; count: number }>;
  }
>;
type OrganGroupMap = Map<
  string,
  {
    departament: string;
    total: number;
    count: number;
    yearlyMap: Map<number, { total: number; count: number }>;
  }
>;

let _cachedSource: CaibSubvencio[] | null = null;
let _cachedYear = 0;
let _cachedGranted: CaibSubvencio[] | null = null;
let _cachedIdentified: CaibSubvencio[] | null = null;
let _cachedBeneficiariMap: BeneficiariGroupMap | null = null;
let _cachedBeneficiariCyMap: BeneficiariGroupMap | null = null;
let _cachedOrganMap: OrganGroupMap | null = null;
let _cachedOrganCyMap: OrganGroupMap | null = null;
const _subvencioSearchText = new WeakMap<CaibSubvencio, string>();

function ensureCache() {
  const source = getSubvencions();
  const year = new Date().getFullYear();
  if (_cachedSource === source && _cachedYear === year) return;
  _cachedSource = source;
  _cachedYear = year;
  _cachedGranted = null;
  _cachedIdentified = null;
  _cachedBeneficiariMap = null;
  _cachedBeneficiariCyMap = null;
  _cachedOrganMap = null;
  _cachedOrganCyMap = null;
}

function getGrantedSubvencions(): CaibSubvencio[] {
  ensureCache();
  if (!_cachedGranted) _cachedGranted = getSubvencions().filter(GRANTED);
  return _cachedGranted;
}

function getIdentifiedSubvencions(): CaibSubvencio[] {
  ensureCache();
  if (!_cachedIdentified) _cachedIdentified = getGrantedSubvencions().filter(IDENTIFIED);
  return _cachedIdentified;
}

function getCachedBeneficiariMap(): BeneficiariGroupMap {
  ensureCache();
  if (!_cachedBeneficiariMap) _cachedBeneficiariMap = groupByBeneficiari(getIdentifiedSubvencions());
  return _cachedBeneficiariMap;
}

function getCachedBeneficiariCyMap(): BeneficiariGroupMap {
  ensureCache();
  if (!_cachedBeneficiariCyMap) {
    _cachedBeneficiariCyMap = groupByBeneficiari(
      getIdentifiedSubvencions().filter((s) => s.year === _cachedYear)
    );
  }
  return _cachedBeneficiariCyMap;
}

function getCachedOrganMap(): OrganGroupMap {
  ensureCache();
  if (!_cachedOrganMap) _cachedOrganMap = groupByOrgan(getGrantedSubvencions());
  return _cachedOrganMap;
}

function getCachedOrganCyMap(): OrganGroupMap {
  ensureCache();
  if (!_cachedOrganCyMap) {
    _cachedOrganCyMap = groupByOrgan(
      getGrantedSubvencions().filter((s) => s.year === _cachedYear)
    );
  }
  return _cachedOrganCyMap;
}

function getSubvencioFoldedText(s: CaibSubvencio): string {
  let text = _subvencioSearchText.get(s);
  if (text === undefined) {
    text = foldText(
      `${s.beneficiari_nom}\n${s.convocatoria}\n${s.departament}\n${s.codi_concessio}`
    );
    _subvencioSearchText.set(s, text);
  }
  return text;
}

/** Exact departament when the name exists (select), otherwise partial text (free-text filter). */
function filterByDepartament(
  subvencions: CaibSubvencio[],
  departament: string
): CaibSubvencio[] {
  if (getSubvencions().some((s) => s.departament === departament)) {
    return subvencions.filter((s) => s.departament === departament);
  }
  const matches = searchMatcher(departament);
  return subvencions.filter((s) => matches(s.departament));
}

/** Convert a CaibSubvencio to the public Subvencio interface. */
function toSubvencio(s: CaibSubvencio): Subvencio {
  return {
    departament: s.departament,
    convocatoria: s.convocatoria,
    bases_reguladores: s.bases_reguladores,
    codi_concessio: s.codi_concessio,
    data_concessio: s.data_concessio,
    beneficiari_nif: s.beneficiari_nif,
    beneficiari_nom: s.beneficiari_nom,
    import_concedit: String(s.import_concedit),
    instrument: s.instrument,
    year: s.year,
  };
}

/** Compare two date strings descending (later dates first). */
function compareDateDesc(a: string, b: string): number {
  if (a === b) return 0;
  return a > b ? -1 : 1;
}

/** Compare two date strings ascending. */
function compareDateAsc(a: string, b: string): number {
  return -compareDateDesc(a, b);
}

/**
 * Build a beneficiari aggregation map.
 * Keyed by beneficiari identity (see beneficiariKey).
 * Only granted subvencions are included.
 */
function groupByBeneficiari(subvencions: CaibSubvencio[]): Map<
  string,
  {
    key: string;
    beneficiari_nif: string;
    beneficiari_nom: string;
    total: number;
    count: number;
    yearlyMap: Map<number, { total: number; count: number }>;
  }
> {
  const map = new Map<
    string,
    {
      key: string;
      beneficiari_nif: string;
      beneficiari_nom: string;
      total: number;
      count: number;
      yearlyMap: Map<number, { total: number; count: number }>;
    }
  >();

  for (const s of subvencions) {
    const key = beneficiariKey(s);
    if (!map.has(key)) {
      map.set(key, {
        key,
        beneficiari_nif: beneficiariId(s),
        beneficiari_nom: s.beneficiari_nom,
        total: 0,
        count: 0,
        yearlyMap: new Map(),
      });
    }
    const entry = map.get(key)!;
    entry.total += s.import_concedit;
    entry.count += 1;
    // Keep the most-seen name (use first encountered — simplest approach)
    if (!entry.beneficiari_nom && s.beneficiari_nom) {
      entry.beneficiari_nom = s.beneficiari_nom;
    }
    const yr = entry.yearlyMap.get(s.year) || { total: 0, count: 0 };
    yr.total += s.import_concedit;
    yr.count += 1;
    entry.yearlyMap.set(s.year, yr);
  }
  return map;
}

/**
 * Build an organ aggregation map keyed by departament.
 */
function groupByOrgan(subvencions: CaibSubvencio[]): Map<
  string,
  {
    departament: string;
    total: number;
    count: number;
    yearlyMap: Map<number, { total: number; count: number }>;
  }
> {
  const map = new Map<
    string,
    {
      departament: string;
      total: number;
      count: number;
      yearlyMap: Map<number, { total: number; count: number }>;
    }
  >();

  for (const s of subvencions) {
    const key = s.departament;
    if (!map.has(key)) {
      map.set(key, {
        departament: key,
        total: 0,
        count: 0,
        yearlyMap: new Map(),
      });
    }
    const entry = map.get(key)!;
    entry.total += s.import_concedit;
    entry.count += 1;
    const yr = entry.yearlyMap.get(s.year) || { total: 0, count: 0 };
    yr.total += s.import_concedit;
    yr.count += 1;
    entry.yearlyMap.set(s.year, yr);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Summary stats
// ---------------------------------------------------------------------------

export async function fetchTotalSubvencions(): Promise<number> {
  return getSubvencions().filter(GRANTED).length;
}

/** Most recent grant in the data. */
export async function fetchLatestDate(): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  return getSubvencions()
    .map((s) => s.data_concessio.slice(0, 10))
    .reduce((max, d) => (d > max && d <= today ? d : max), "");
}

export async function fetchTotalAmount(): Promise<number> {
  return getSubvencions()
    .filter(GRANTED)
    .reduce((sum, s) => sum + s.import_concedit, 0);
}

export async function fetchUniqueBeneficiaris(): Promise<number> {
  const subvencions = getSubvencions().filter(GRANTED).filter(IDENTIFIED);
  return new Set(subvencions.map(beneficiariKey)).size;
}

// ---------------------------------------------------------------------------
// Yearly trend
// ---------------------------------------------------------------------------

export async function fetchYearlyTrend(): Promise<YearlyAggregation[]> {
  const subvencions = getSubvencions().filter(GRANTED);
  const yearMap = new Map<number, { total: number; count: number }>();

  for (const s of subvencions) {
    const entry = yearMap.get(s.year) || { total: 0, count: 0 };
    entry.total += s.import_concedit;
    entry.count += 1;
    yearMap.set(s.year, entry);
  }

  return Array.from(yearMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([year, { total, count }]) => ({
      year: String(year),
      total: String(total),
      num_subvencions: String(count),
    }));
}

// ---------------------------------------------------------------------------
// Top beneficiaris (for home page)
// ---------------------------------------------------------------------------

export async function fetchTopBeneficiaris(
  limit: number,
  opts?: { minYear?: number; maxYear?: number; organ?: string }
): Promise<BeneficiariAggregation[]> {
  let subvencions = getSubvencions().filter(GRANTED);

  if (opts?.minYear != null) {
    subvencions = subvencions.filter((s) => s.year >= opts.minYear!);
  }
  if (opts?.maxYear != null) {
    subvencions = subvencions.filter((s) => s.year <= opts.maxYear!);
  }
  if (opts?.organ) {
    const organ = opts.organ.toLowerCase();
    subvencions = subvencions.filter((s) =>
      s.departament.toLowerCase().includes(organ)
    );
  }

  const map = groupByBeneficiari(subvencions.filter(IDENTIFIED));
  const entries = Array.from(map.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);

  return entries.map((e) => ({
    beneficiari_nif: e.beneficiari_nif,
    beneficiari_nom: e.beneficiari_nom,
    total: String(e.total),
    num_subvencions: String(e.count),
  }));
}

// ---------------------------------------------------------------------------
// Beneficiaris list (paginated, searchable)
// ---------------------------------------------------------------------------

export type BeneficiariSort =
  | "total-desc"
  | "total-asc"
  | "count-desc"
  | "count-asc"
  | "name-asc"
  | "name-desc"
  | "current_year-desc"
  | "current_year-asc";

export async function fetchBeneficiaris(
  offset: number,
  limit: number,
  search?: string,
  sort: BeneficiariSort = "total-desc"
): Promise<BeneficiariAggregation[]> {
  const map = getCachedBeneficiariMap();

  let entries = Array.from(map.values());

  if (search) {
    const matches = searchMatcher(search);
    entries = entries.filter((e) => matches(e.beneficiari_nom, e.beneficiari_nif));
  }

  const cyMap = getCachedBeneficiariCyMap();

  switch (sort) {
    case "total-asc":
      entries.sort((a, b) => a.total - b.total);
      break;
    case "count-desc":
      entries.sort((a, b) => b.count - a.count);
      break;
    case "count-asc":
      entries.sort((a, b) => a.count - b.count);
      break;
    case "name-asc":
      entries.sort((a, b) =>
        a.beneficiari_nom.localeCompare(b.beneficiari_nom, "ca")
      );
      break;
    case "name-desc":
      entries.sort((a, b) =>
        b.beneficiari_nom.localeCompare(a.beneficiari_nom, "ca")
      );
      break;
    case "current_year-desc":
      entries.sort(
        (a, b) =>
          (cyMap.get(b.key)?.total ?? 0) -
          (cyMap.get(a.key)?.total ?? 0)
      );
      break;
    case "current_year-asc":
      entries.sort(
        (a, b) =>
          (cyMap.get(a.key)?.total ?? 0) -
          (cyMap.get(b.key)?.total ?? 0)
      );
      break;
    default:
      entries.sort((a, b) => b.total - a.total);
      break;
  }

  return entries.slice(offset, offset + limit).map((e) => {
    const cyTotal = cyMap.get(e.key)?.total ?? 0;
    return {
      beneficiari_nif: e.beneficiari_nif,
      beneficiari_nom: e.beneficiari_nom,
      total: String(e.total),
      num_subvencions: String(e.count),
      total_current_year: String(cyTotal),
    };
  });
}

export async function fetchBeneficiarisCount(search?: string): Promise<number> {
  const map = getCachedBeneficiariMap();
  let entries = Array.from(map.values());

  if (search) {
    const matches = searchMatcher(search);
    entries = entries.filter((e) => matches(e.beneficiari_nom, e.beneficiari_nif));
  }

  return entries.length;
}

/** Ids with their own URL (sitemap). Masked NIFs are left out: they don't identify anyone. */
export async function fetchBeneficiariIdsPage(
  offset = 0,
  limit = DEFAULT_PAGE_SIZE
): Promise<string[]> {
  const map = getCachedBeneficiariMap();
  const ids = Array.from(map.keys()).filter((id) => !isMaskedNif(id));
  ids.sort();
  return ids.slice(offset, offset + limit);
}

// ---------------------------------------------------------------------------
// Beneficiari detail
// ---------------------------------------------------------------------------

export async function fetchBeneficiariDetail(
  id: string,
  name?: string
): Promise<{
  beneficiari: BeneficiariAggregation;
  yearly: BeneficiariYearAggregation[];
}> {
  const subvencions = filterByBeneficiari(getSubvencions().filter(GRANTED), id, name);

  const entry = groupByBeneficiari(subvencions).values().next().value;

  if (!entry) {
    return {
      beneficiari: {
        beneficiari_nif: id,
        beneficiari_nom: name || "",
        total: "0",
        num_subvencions: "0",
      },
      yearly: [],
    };
  }

  const yearly: BeneficiariYearAggregation[] = Array.from(
    entry.yearlyMap.entries()
  )
    .sort(([a], [b]) => a - b)
    .map(([year, { total, count }]) => ({
      beneficiari_nom: entry.beneficiari_nom,
      beneficiari_nif: entry.beneficiari_nif,
      year: String(year),
      total: String(total),
      num_subvencions: String(count),
    }));

  return {
    beneficiari: {
      beneficiari_nif: entry.beneficiari_nif,
      beneficiari_nom: entry.beneficiari_nom,
      total: String(entry.total),
      num_subvencions: String(entry.count),
    },
    yearly,
  };
}

export async function fetchBeneficiariSubvencions(
  id: string,
  name?: string,
  offset = 0,
  limit = DEFAULT_PAGE_SIZE
): Promise<Subvencio[]> {
  const subvencions = filterByBeneficiari(getSubvencions().filter(GRANTED), id, name);

  subvencions.sort((a, b) => compareDateDesc(a.data_concessio, b.data_concessio));
  return subvencions.slice(offset, offset + limit).map(toSubvencio);
}

export async function fetchBeneficiariSubvencionsCount(
  id: string,
  name?: string
): Promise<number> {
  const subvencions = filterByBeneficiari(getSubvencions().filter(GRANTED), id, name);

  return subvencions.length;
}

export async function fetchBeneficiariLastGrantDate(
  id: string,
  name?: string
): Promise<string | undefined> {
  const subvencions = filterByBeneficiari(getSubvencions().filter(GRANTED), id, name);

  if (subvencions.length === 0) return undefined;
  subvencions.sort((a, b) => compareDateDesc(a.data_concessio, b.data_concessio));
  return subvencions[0].data_concessio || undefined;
}

export async function fetchBeneficiariTopOrgans(
  id: string,
  name?: string,
  limit = 10
): Promise<OrganAggregation[]> {
  const subvencions = filterByBeneficiari(getSubvencions().filter(GRANTED), id, name);

  const map = groupByOrgan(subvencions);
  const entries = Array.from(map.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);

  return entries.map((e) => ({
    departament: e.departament,
    total: String(e.total),
    num_subvencions: String(e.count),
  }));
}

// ---------------------------------------------------------------------------
// Top organs (for home page)
// ---------------------------------------------------------------------------

export async function fetchTopOrgans(
  limit: number,
  opts?: { minYear?: number; maxYear?: number }
): Promise<OrganAggregation[]> {
  let subvencions = getSubvencions().filter(GRANTED);

  if (opts?.minYear != null) {
    subvencions = subvencions.filter((s) => s.year >= opts.minYear!);
  }
  if (opts?.maxYear != null) {
    subvencions = subvencions.filter((s) => s.year <= opts.maxYear!);
  }

  const map = groupByOrgan(subvencions);
  return Array.from(map.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
    .map((e) => ({
      departament: e.departament,
      total: String(e.total),
      num_subvencions: String(e.count),
    }));
}

// ---------------------------------------------------------------------------
// Organs list (paginated, searchable)
// ---------------------------------------------------------------------------

export type OrganSort =
  | "total-desc"
  | "total-asc"
  | "count-desc"
  | "count-asc"
  | "name-asc"
  | "name-desc"
  | "current_year-desc"
  | "current_year-asc";

export async function fetchOrgans(
  offset: number,
  limit: number,
  search?: string,
  opts?: {
    includeCurrentYear?: boolean;
    minYear?: number;
    maxYear?: number;
    sort?: OrganSort;
  }
): Promise<OrganAggregation[]> {
  const sort: OrganSort = opts?.sort ?? "total-desc";

  const map = getCachedOrganMap();

  let entries = Array.from(map.values());

  if (search) {
    const matches = searchMatcher(search);
    entries = entries.filter((e) => matches(e.departament));
  }

  const needsCurrentYear =
    sort.startsWith("current_year") || opts?.includeCurrentYear;
  const currentYearMap = needsCurrentYear ? getCachedOrganCyMap() : null;

  switch (sort) {
    case "total-asc":
      entries.sort((a, b) => a.total - b.total);
      break;
    case "count-desc":
      entries.sort((a, b) => b.count - a.count);
      break;
    case "count-asc":
      entries.sort((a, b) => a.count - b.count);
      break;
    case "name-asc":
      entries.sort((a, b) => a.departament.localeCompare(b.departament, "ca"));
      break;
    case "name-desc":
      entries.sort((a, b) => b.departament.localeCompare(a.departament, "ca"));
      break;
    case "current_year-desc":
      entries.sort(
        (a, b) =>
          (currentYearMap!.get(b.departament)?.total ?? 0) -
          (currentYearMap!.get(a.departament)?.total ?? 0)
      );
      break;
    case "current_year-asc":
      entries.sort(
        (a, b) =>
          (currentYearMap!.get(a.departament)?.total ?? 0) -
          (currentYearMap!.get(b.departament)?.total ?? 0)
      );
      break;
    default:
      entries.sort((a, b) => b.total - a.total);
      break;
  }

  const page = entries.slice(offset, offset + limit);

  if (opts?.includeCurrentYear) {
    const resolvedCurrentYearMap = currentYearMap ?? getCachedOrganCyMap();

    return page.map((e) => {
      const cy = resolvedCurrentYearMap.get(e.departament);
      return {
        departament: e.departament,
        total: String(e.total),
        num_subvencions: String(e.count),
        total_current_year: cy ? String(cy.total) : "0",
      };
    });
  }

  return page.map((e) => ({
    departament: e.departament,
    total: String(e.total),
    num_subvencions: String(e.count),
  }));
}

export async function fetchOrgansCount(search?: string): Promise<number> {
  const map = getCachedOrganMap();
  let entries = Array.from(map.values());

  if (search) {
    const matches = searchMatcher(search);
    entries = entries.filter((e) => matches(e.departament));
  }

  return entries.length;
}

export async function fetchOrganNamesPage(
  offset = 0,
  limit = DEFAULT_PAGE_SIZE
): Promise<string[]> {
  const map = getCachedOrganMap();
  const names = Array.from(map.keys());
  names.sort();
  return names.slice(offset, offset + limit);
}

// ---------------------------------------------------------------------------
// Organ detail
// ---------------------------------------------------------------------------

export async function fetchOrganDetail(organ: string): Promise<{
  organ: OrganAggregation;
  yearly: OrganYearAggregation[];
}> {
  const subvencions = getSubvencions()
    .filter(GRANTED)
    .filter((s) => s.departament === organ);

  let total = 0;
  let count = 0;
  const yearMap = new Map<number, { total: number; count: number }>();

  for (const s of subvencions) {
    total += s.import_concedit;
    count += 1;
    const yr = yearMap.get(s.year) || { total: 0, count: 0 };
    yr.total += s.import_concedit;
    yr.count += 1;
    yearMap.set(s.year, yr);
  }

  const yearly: OrganYearAggregation[] = Array.from(yearMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([year, { total: t, count: cnt }]) => ({
      departament: organ,
      year: String(year),
      total: String(t),
      num_subvencions: String(cnt),
    }));

  return {
    organ: {
      departament: organ,
      total: String(total),
      num_subvencions: String(count),
    },
    yearly,
  };
}

export async function fetchOrganSubvencions(
  organ: string,
  offset: number,
  limit: number,
  filters?: { year?: string }
): Promise<Subvencio[]> {
  let subvencions = getSubvencions()
    .filter(GRANTED)
    .filter((s) => s.departament === organ);

  if (filters?.year) {
    const yr = parseInt(filters.year, 10);
    subvencions = subvencions.filter((s) => s.year === yr);
  }

  subvencions.sort((a, b) => compareDateDesc(a.data_concessio, b.data_concessio));
  return subvencions.slice(offset, offset + limit).map(toSubvencio);
}

export async function fetchOrganRecentSubvencions(
  organ: string,
  limit: number
): Promise<Subvencio[]> {
  const subvencions = getSubvencions()
    .filter(GRANTED)
    .filter((s) => s.departament === organ);

  subvencions.sort((a, b) => compareDateDesc(a.data_concessio, b.data_concessio));
  return subvencions.slice(0, limit).map(toSubvencio);
}

export async function fetchOrganSubvencionsCount(organName: string): Promise<number> {
  return getSubvencions()
    .filter(GRANTED)
    .filter((s) => s.departament === organName).length;
}

export async function fetchOrganLastGrantDate(
  organ: string
): Promise<string | undefined> {
  const subvencions = getSubvencions()
    .filter(GRANTED)
    .filter((s) => s.departament === organ);

  if (subvencions.length === 0) return undefined;
  subvencions.sort((a, b) => compareDateDesc(a.data_concessio, b.data_concessio));
  return subvencions[0].data_concessio || undefined;
}

export async function fetchOrganTopBeneficiaris(
  organ: string,
  limit: number
): Promise<BeneficiariAggregation[]> {
  const subvencions = getSubvencions()
    .filter(GRANTED)
    .filter((s) => s.departament === organ);

  const map = groupByBeneficiari(subvencions.filter(IDENTIFIED));
  const entries = Array.from(map.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);

  return entries.map((e) => ({
    beneficiari_nif: e.beneficiari_nif,
    beneficiari_nom: e.beneficiari_nom,
    total: String(e.total),
    num_subvencions: String(e.count),
  }));
}

// ---------------------------------------------------------------------------
// Subvencions explorer (paginated, filtered)
// ---------------------------------------------------------------------------

export async function fetchSubvencions(
  filters: SubvencioFilters
): Promise<Subvencio[]> {
  const {
    year,
    departament,
    instrument,
    amountMin,
    amountMax,
    nif,
    beneficiari_nom: beneficiariNom,
    convocatoria,
    search,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
    orderBy,
    orderDir = "DESC",
  } = filters;

  let subvencions = getSubvencions().filter(GRANTED);

  if (year) {
    const yr = parseInt(year, 10);
    subvencions = subvencions.filter((s) => s.year === yr);
  }
  if (departament) {
    subvencions = filterByDepartament(subvencions, departament);
  }
  if (instrument) {
    subvencions = subvencions.filter((s) => s.instrument === instrument);
  }
  if (amountMin) {
    const min = parseFloat(amountMin);
    if (!isNaN(min)) {
      subvencions = subvencions.filter((s) => s.import_concedit >= min);
    }
  }
  if (amountMax) {
    const max = parseFloat(amountMax);
    if (!isNaN(max)) {
      subvencions = subvencions.filter((s) => s.import_concedit <= max);
    }
  }
  if (nif) {
    subvencions = filterByBeneficiari(subvencions, nif, beneficiariNom);
  } else if (beneficiariNom) {
    const q = beneficiariNom.toLowerCase();
    subvencions = subvencions.filter((s) =>
      s.beneficiari_nom.toLowerCase().includes(q)
    );
  }
  if (convocatoria) {
    const q = convocatoria.toLowerCase();
    subvencions = subvencions.filter((s) =>
      s.convocatoria.toLowerCase().includes(q)
    );
  }
  if (search) {
    const tokens = searchTokens(search);
    subvencions = subvencions.filter((s) => {
      const text = getSubvencioFoldedText(s);
      return tokens.every((t) => text.includes(t));
    });
  }

  const isAmountSort = orderBy && orderBy.includes("import");

  if (isAmountSort) {
    if (orderDir === "ASC") {
      subvencions.sort((a, b) => a.import_concedit - b.import_concedit);
    } else {
      subvencions.sort((a, b) => b.import_concedit - a.import_concedit);
    }
  } else {
    if (orderDir === "ASC") {
      subvencions.sort((a, b) =>
        compareDateAsc(a.data_concessio, b.data_concessio)
      );
    } else {
      subvencions.sort((a, b) =>
        compareDateDesc(a.data_concessio, b.data_concessio)
      );
    }
  }

  const offset = (page - 1) * pageSize;
  return subvencions.slice(offset, offset + pageSize).map(toSubvencio);
}

export async function fetchSubvencionsCount(
  filters: SubvencioFilters
): Promise<number> {
  const {
    year,
    departament,
    instrument,
    amountMin,
    amountMax,
    nif,
    beneficiari_nom: beneficiariNom,
    convocatoria,
    search,
  } = filters;

  let subvencions = getSubvencions().filter(GRANTED);

  if (year) {
    const yr = parseInt(year, 10);
    subvencions = subvencions.filter((s) => s.year === yr);
  }
  if (departament) {
    subvencions = filterByDepartament(subvencions, departament);
  }
  if (instrument) {
    subvencions = subvencions.filter((s) => s.instrument === instrument);
  }
  if (amountMin) {
    const min = parseFloat(amountMin);
    if (!isNaN(min)) {
      subvencions = subvencions.filter((s) => s.import_concedit >= min);
    }
  }
  if (amountMax) {
    const max = parseFloat(amountMax);
    if (!isNaN(max)) {
      subvencions = subvencions.filter((s) => s.import_concedit <= max);
    }
  }
  if (nif) {
    subvencions = filterByBeneficiari(subvencions, nif, beneficiariNom);
  } else if (beneficiariNom) {
    const q = beneficiariNom.toLowerCase();
    subvencions = subvencions.filter((s) =>
      s.beneficiari_nom.toLowerCase().includes(q)
    );
  }
  if (convocatoria) {
    const q = convocatoria.toLowerCase();
    subvencions = subvencions.filter((s) =>
      s.convocatoria.toLowerCase().includes(q)
    );
  }
  if (search) {
    const tokens = searchTokens(search);
    subvencions = subvencions.filter((s) => {
      const text = getSubvencioFoldedText(s);
      return tokens.every((t) => text.includes(t));
    });
  }

  return subvencions.length;
}

// ---------------------------------------------------------------------------
// Subvencions by beneficiaris (for persones page)
// ---------------------------------------------------------------------------

export async function fetchSubvencionsByBeneficiaris(
  filters: BeneficiariSubvencioFilters
): Promise<Subvencio[]> {
  const {
    nifs,
    names,
    nifDateWindows,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
    orderDir,
    departament,
    dateFrom,
    dateTo,
  } = filters;

  let subvencions = getSubvencions().filter(GRANTED).filter(IDENTIFIED);

  if ((nifs && nifs.length > 0) || (names && names.length > 0)) {
    const nifSet = new Set(nifs || []);
    const nameLowers = (names || []).map((n) => n.toLowerCase());

    subvencions = subvencions.filter((s) => {
      if (nifSet.has(s.beneficiari_nif)) return true;
      if (nameLowers.some((n) => s.beneficiari_nom.toLowerCase().includes(n)))
        return true;
      return false;
    });
  }

  if (nifDateWindows && nifDateWindows.length > 0) {
    subvencions = subvencions.filter((s) => {
      return nifDateWindows.some((w) => {
        if (w.nif !== s.beneficiari_nif) return false;
        const date = s.data_concessio;
        if (w.dateFrom && date < w.dateFrom) return false;
        if (w.dateTo && date > w.dateTo) return false;
        return true;
      });
    });
  }

  if (departament) {
    subvencions = filterByDepartament(subvencions, departament);
  }

  if (dateFrom) {
    subvencions = subvencions.filter((s) => s.data_concessio >= dateFrom);
  }
  if (dateTo) {
    subvencions = subvencions.filter((s) => s.data_concessio <= dateTo);
  }

  if (orderDir === "ASC") {
    subvencions.sort((a, b) =>
      compareDateAsc(a.data_concessio, b.data_concessio)
    );
  } else {
    subvencions.sort((a, b) =>
      compareDateDesc(a.data_concessio, b.data_concessio)
    );
  }

  const offset = (page - 1) * pageSize;
  return subvencions.slice(offset, offset + pageSize).map(toSubvencio);
}

export async function fetchSubvencionsByBeneficiarisCount(
  filters: BeneficiariSubvencioFilters
): Promise<number> {
  const { nifs, names, nifDateWindows, departament, dateFrom, dateTo } =
    filters;

  let subvencions = getSubvencions().filter(GRANTED).filter(IDENTIFIED);

  if ((nifs && nifs.length > 0) || (names && names.length > 0)) {
    const nifSet = new Set(nifs || []);
    const nameLowers = (names || []).map((n) => n.toLowerCase());

    subvencions = subvencions.filter((s) => {
      if (nifSet.has(s.beneficiari_nif)) return true;
      if (nameLowers.some((n) => s.beneficiari_nom.toLowerCase().includes(n)))
        return true;
      return false;
    });
  }

  if (nifDateWindows && nifDateWindows.length > 0) {
    subvencions = subvencions.filter((s) => {
      return nifDateWindows.some((w) => {
        if (w.nif !== s.beneficiari_nif) return false;
        const date = s.data_concessio;
        if (w.dateFrom && date < w.dateFrom) return false;
        if (w.dateTo && date > w.dateTo) return false;
        return true;
      });
    });
  }

  if (departament) {
    subvencions = filterByDepartament(subvencions, departament);
  }

  if (dateFrom) {
    subvencions = subvencions.filter((s) => s.data_concessio >= dateFrom);
  }
  if (dateTo) {
    subvencions = subvencions.filter((s) => s.data_concessio <= dateTo);
  }

  return subvencions.length;
}

export async function fetchSubvencionsByBeneficiarisSummary(
  filters: BeneficiariSubvencioFilters
): Promise<{ total: number; totalAmount: number }> {
  const { nifs, names, nifDateWindows, departament, dateFrom, dateTo } =
    filters;

  let subvencions = getSubvencions().filter(GRANTED).filter(IDENTIFIED);

  if ((nifs && nifs.length > 0) || (names && names.length > 0)) {
    const nifSet = new Set(nifs || []);
    const nameLowers = (names || []).map((n) => n.toLowerCase());

    subvencions = subvencions.filter((s) => {
      if (nifSet.has(s.beneficiari_nif)) return true;
      if (nameLowers.some((n) => s.beneficiari_nom.toLowerCase().includes(n)))
        return true;
      return false;
    });
  }

  if (nifDateWindows && nifDateWindows.length > 0) {
    subvencions = subvencions.filter((s) => {
      return nifDateWindows.some((w) => {
        if (w.nif !== s.beneficiari_nif) return false;
        const date = s.data_concessio;
        if (w.dateFrom && date < w.dateFrom) return false;
        if (w.dateTo && date > w.dateTo) return false;
        return true;
      });
    });
  }

  if (departament) {
    subvencions = filterByDepartament(subvencions, departament);
  }

  if (dateFrom) {
    subvencions = subvencions.filter((s) => s.data_concessio >= dateFrom);
  }
  if (dateTo) {
    subvencions = subvencions.filter((s) => s.data_concessio <= dateTo);
  }

  const totalAmount = subvencions.reduce(
    (sum, s) => sum + s.import_concedit,
    0
  );

  return { total: subvencions.length, totalAmount };
}

// ---------------------------------------------------------------------------
// Instrument distribution
// ---------------------------------------------------------------------------

export async function fetchInstrumentDistribution(): Promise<
  InstrumentAggregation[]
> {
  const subvencions = getSubvencions().filter(GRANTED);
  const map = new Map<string, { total: number; count: number }>();

  for (const s of subvencions) {
    const key = s.instrument || "Desconegut";
    const entry = map.get(key) || { total: 0, count: 0 };
    entry.total += s.import_concedit;
    entry.count += 1;
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .sort(([, a], [, b]) => b.count - a.count)
    .map(([instrument, { total, count }]) => ({
      instrument,
      total: String(count),
      amount: String(total),
    }));
}
