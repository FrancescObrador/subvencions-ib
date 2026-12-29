# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project goal

**subvencions.ib** is a visualizer of public subsidies and grants from the Govern de les Illes Balears (CAIB), modelled after [subvencions.cat](https://subvencions.cat) (which uses RAISC data from Catalunya). The codebase is a fully migrated fork of `contractes-ib`.

**Data disclaimer (shown in the UI):**
> subvencions.ib és un visualitzador independent. Totes les dades provenen directament del portal de dades obertes del Govern de les Illes Balears (CAIB). Les hem reorganitzat i hem anonimitzat les persones físiques; no les hem validat. Els imports agregats són una suma directa dels registres publicats i poden no ser comparables ni sumables entre si. Per a dades oficials i verificades, consulteu directament el portal de dades obertes de la CAIB.

## Commands

```bash
pnpm install     # Install dependencies
pnpm ingest      # Download CAIB subvencions CSV → data/caib/subvencions.json
pnpm dev         # Start dev server at http://localhost:3000
pnpm build       # pnpm ingest && next build
pnpm lint        # Run ESLint
pnpm doctor      # React Doctor checks
```

`pnpm test` runs `tests/*.test.mjs` with `node --test` (synthetic data; needs Node 22.18+).

**Important:** `pnpm dev` does NOT run ingest automatically. Run `pnpm ingest` at least once first, otherwise the app shows empty data.

## Environment variables

```
TURSO_URL=libsql://<db-name>-<org>.turso.io
TURSO_TOKEN=<db-token>       # or TURSO_AUTH_TOKEN
```

Without these, BORME data (administrator/person search) is silently disabled — the site still works.

## Architecture

**Monorepo** with `pnpm-workspace.yaml`:
- `/` — Next.js 16 web app (App Router, Server Components)

### Data source

**CAIB subvencions CSV** — Concessions de subvencions de la Comunitat Autònoma de les Illes Balears.
- **URL:** `https://intranet.caib.es/opendatacataleg/files/dataset/transparencia/TRA__concessions_subvencions_ca.csv`
- **Dataset page:** `https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e`
- **Format:** semicolon-separated, UTF-8, ~60 MB, updated quarterly. Amounts are already plain floats.
- **Columns:** `Departament;Convocatòria;Bases reguladores;Codi de concessió;Data de concessió;CIF/NIF Beneficiari;Nom Beneficiari;Import;Instrument`
- **Coverage:** All subsidies/grants published by the CAIB to the BDNS (Base de Dades Nacional de Subvencions). ~165.000 records (Dec 2026, from 2022 on).
- **Natural persons are anonymized** by `scripts/anonymize.mjs` during ingest (RD 130/2019 art. 7.7): NIF becomes `ANONIMITZAT`, name and grant code are dropped. They count in totals but never in beneficiary rankings. Do not undo this: the output is published as a public GitHub release.
- `scripts/ingest.mjs` downloads it, parses it, writes `data/caib/subvencions.json` (gitignored)
- `src/lib/caib-data.ts` loads it at startup (module-level singleton, server-side only)
- All queries in `src/lib/api.ts` are pure JavaScript array operations — no network calls at runtime

**Secondary: Turso (libsql)** — BORME (Spanish company registry) data for administrator/person history. Optional. `src/lib/borme.ts`.

### Key files

| File | Purpose |
|------|---------|
| `scripts/ingest.mjs` | Downloads CAIB subvencions CSV, writes `data/caib/subvencions.json` |
| `src/lib/caib-data.ts` | Loads `subvencions.json` into in-memory singleton. Defines `CaibSubvencio` interface |
| `src/lib/api.ts` | All data-fetching functions (array ops on cached data). Main business logic layer |
| `src/lib/types.ts` | TypeScript interfaces: `Subvencio`, `BeneficiariAggregation`, `OrganAggregation`, `SubvencioFilters`, etc. |
| `src/lib/borme.ts` | Turso client and BORME queries (admin history, person search) |
| `src/lib/beneficiari-identity.ts` | Handles masked NIFs. `buildBeneficiariHref`, `buildBeneficiariIdentityKey` |
| `src/lib/company-identity.ts` | Legacy helper kept for backward compat (persones pages) |
| `src/config/constants.ts` | CSV URL, cache durations, site metadata, `DATA_DISCLAIMER` |

### Data model

#### `CaibSubvencio` (raw, internal — `src/lib/caib-data.ts`)

| Field | Type | Source column |
|-------|------|---------------|
| `departament` | `string` | Departament |
| `convocatoria` | `string` | Convocatòria |
| `bases_reguladores` | `string` | Bases reguladores (may be garbage `file:///` path) |
| `codi_concessio` | `string` | Codi de concessió |
| `data_concessio` | `string` | Data de concessió (ISO: `2025-12-29`) |
| `beneficiari_nif` | `string` | CIF/NIF Beneficiari (may be masked `****8850*`) |
| `beneficiari_nom` | `string` | Nom Beneficiari |
| `import_concedit` | `number` | Import (plain float) |
| `instrument` | `string` | Instrument |
| `year` | `number` | Derived from `data_concessio` |

#### `Subvencio` (public API type — `src/lib/types.ts`)
Same as `CaibSubvencio` but `import_concedit` is `string` for UI compatibility.

**Granted filter:** A subvencio is valid if `(beneficiari_nif !== "" || beneficiari_nom !== "")` AND `import_concedit > 0`.

**Beneficiari key:** Uses `beneficiari_nif` when non-empty, else `NOM:${beneficiari_nom}` (for records without NIF).

### App routes

| Route | Description |
|-------|-------------|
| `/` | Dashboard: KPIs, top beneficiaris, top organs, yearly trend, recent grants |
| `/beneficiaris` | Beneficiary ranking with search/pagination/CSV export |
| `/beneficiaris/[id]` | Beneficiary detail: yearly evolution, top organs, subsidies list |
| `/subvencions` | Subsidy explorer: filters by year, departament, instrument, amount, search |
| `/organismes` | Granting organs ranking with search/pagination/CSV export |
| `/organismes/[id]` | Organ detail: KPIs, yearly evolution, top beneficiaris, recent grants |
| `/persones` | Person search (via BORME/Turso) |
| `/persones/[name]` | Person profile (companies administered, linked subsidies) |
| `/about` | About page |
| `/legal` | Legal/privacy |

### API routes

| Route | Description |
|-------|-------------|
| `/api/subvencions` | Subsidy search/filter (replaces old `/api/contractes`) |
| `/api/beneficiaris` | Beneficiary search/ranking (replaces old `/api/empreses`) |
| `/api/beneficiaris/[nif]/subvencions` | Paginated subsidies for a specific beneficiary |
| `/api/organismes` | Organ search/ranking |
| `/api/persones` | Person search (proxies to Turso/BORME) |
| `/api/persones/[name]/contractes` | Person subsidies (field name kept for CLI compat) |

All routes return `{ data, total? }` in JSON or CSV if `format=csv`. Cache: `s-maxage=21600` (6h), `stale-while-revalidate=86400` (24h).

### `src/lib/api.ts` — exported functions

**Summary stats:**
- `fetchTotalSubvencions()` — total granted count
- `fetchTotalAmount()` — total import_concedit (€)
- `fetchUniqueBeneficiaris()` — unique beneficiary count
- `fetchYearlyTrend()` — `YearlyAggregation[]` per year

**Beneficiaris:**
- `fetchTopBeneficiaris(limit, opts?)` — top by amount; opts: minYear, maxYear, organ
- `fetchBeneficiaris(offset, limit, search?, sort?)` — paginated; sort: total-desc/asc, count-desc/asc, name-asc/desc, current_year-desc/asc
- `fetchBeneficiarisCount(search?)`
- `fetchBeneficiariIdsPage(offset, limit)`
- `fetchBeneficiariDetail(id, name?)` — returns `{ beneficiari, yearly }`
- `fetchBeneficiariSubvencions(id, name?, offset, limit)`
- `fetchBeneficiariSubvencionsCount(id, name?)`
- `fetchBeneficiariLastGrantDate(id, name?)`
- `fetchBeneficiariTopOrgans(id, name?, limit)`

**Organs:**
- `fetchTopOrgans(limit, opts?)` — opts: minYear, maxYear
- `fetchOrgans(offset, limit, search?, opts?)` — opts: includeCurrentYear, sort
- `fetchOrgansCount(search?)`
- `fetchOrganNamesPage(offset, limit)`
- `fetchOrganDetail(organ)` — returns `{ organ, yearly }`
- `fetchOrganSubvencions(organ, offset, limit, filters?)`
- `fetchOrganRecentSubvencions(organ, limit)`
- `fetchOrganSubvencionsCount(organName)`
- `fetchOrganLastGrantDate(organ)`
- `fetchOrganTopBeneficiaris(organ, limit)`

**Subvencions explorer:**
- `fetchSubvencions(filters: SubvencioFilters)`
- `fetchSubvencionsCount(filters: SubvencioFilters)`

**Persones (cross-beneficiari):**
- `fetchSubvencionsByBeneficiaris(filters: BeneficiariSubvencioFilters)`
- `fetchSubvencionsByBeneficiarisCount(filters)`
- `fetchSubvencionsByBeneficiarisSummary(filters)` — `{ total, totalAmount }`

**Distribution:**
- `fetchInstrumentDistribution()` — `InstrumentAggregation[]` by instrument type

### Beneficiary identity

Some NIFs are masked (`****8850*`). Use `buildBeneficiariIdentityKey(nif, nom)` from `src/lib/beneficiari-identity.ts` for consistent keys, and `buildBeneficiariHref(nif, nom)` to generate links with `?name=` query param for masked NIFs.

### Build / deployment

`pnpm build` runs `node scripts/ingest.mjs && next build`. On Vercel, `ingest.mjs` downloads the pre-built anonymized `subvencions.json` (and verifies `subvencions.json.sha256` when published) from GitHub Releases `data-latest`, generated quarterly by `.github/workflows/ingest.yml`. Locally and in GitHub Actions it downloads and parses the raw CAIB CSV and runs `scripts/verify-dataset.mjs` before publishing.

BORME person pages (`/persones*`, `/api/persones*`, and `BormeSummaryCard`) are disabled by default unless `ENABLE_BORME_PERSON_PAGES=true`.

### Legacy cleanup note

Dead legacy files inherited from `contractes-ib` (`packages/contractes-cli`, `scripts/ingest-historic.mjs`, `data/caib/contracts-historic.json`, `src/lib/company-identity.ts`, `src/lib/csv.ts`, and unused contract components/charts) have been removed.
