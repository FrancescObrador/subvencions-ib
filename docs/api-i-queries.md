# APIs i consultes al dataset de subvencions

## Fonts de dades

### 1. CAIB subvencions CSV (font principal)

- **URL descàrrega:** `https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e/resource/3b7c5819-57ec-47fe-8594-d3a0a1985e49/download/concessions_subvencions_ca.csv`
- **Dataset:** `https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e`
- **Nom oficial:** Concessions Subvencions Comunitat Autònoma Illes Balears
- **Cobertura:** Totes les subvencions i ajuts concedits per la CAIB i publicats al BDNS (Base de Dades Nacional de Subvencions)
- **Format:** CSV separat per punt i coma, UTF-8, ~29.8 MB, actualització trimestral
- **Imports:** Floats directes (sense format espanyol de milers)
- **Última actualització:** Gener 2026
- **Llicència:** Creative Commons Attribution
- **Editor:** DG de Coordinació i Transparència, Govern de les Illes Balears
- **Ingestió:** `scripts/ingest.mjs` el descarrega, el parseja i escriu `data/caib/subvencions.json` (gitignored)
- **Càrrega:** `src/lib/caib-data.ts` carrega el JSON en un singleton de mòdul. Totes les consultes usen la mateixa referència en memòria

### 2. Turso / BORME (font secundària, opcional)

- Base de dades libsql allotjada a Turso
- Conté dades del Registre Mercantil (BORME): historial d'administradors, cerca de persones
- Es configura amb `TURSO_URL` i `TURSO_TOKEN`. Si no hi ha credencials, degrada silenciosament
- Codi a `src/lib/borme.ts`. Inclou caché en memòria amb TTL

---

## Model de dades

### `CaibSubvencio` (raw, intern — `src/lib/caib-data.ts`)

Estructura directa del JSON ingerit. `import_concedit` ja és `number`.

| Camp | Tipus | Columna CSV | Notes |
|------|-------|-------------|-------|
| `departament` | `string` | Departament | Òrgan concedent |
| `convocatoria` | `string` | Convocatòria | Nom del programa de subvenció |
| `bases_reguladores` | `string` | Bases reguladores | URL BOIB (pot ser `file:///` — artefacte de qualitat de dades) |
| `codi_concessio` | `string` | Codi de concessió | p.ex. `SB137917231` |
| `data_concessio` | `string` | Data de concessió | ISO: `2025-12-29` |
| `beneficiari_nif` | `string` | CIF/NIF Beneficiari | Pot ser emmascarat: `****8850*` per a persones físiques |
| `beneficiari_nom` | `string` | Nom Beneficiari | Empresa o persona |
| `import_concedit` | `number` | Import | Float directe (€) |
| `instrument` | `string` | Instrument | p.ex. `SUBVENCIÓ i LLIURAMENT DINERARI SENSE CONTRAPRESTACIÓ` |
| `year` | `number` | — | Derivat de `data_concessio` |

### `Subvencio` (públic, retornat per l'API — `src/lib/types.ts`)

Igual que `CaibSubvencio` però `import_concedit` s'exposa com a `string` per compatibilitat amb la UI.

**Criteri "concedit" (`GRANTED`):** Una subvenció és vàlida si `(beneficiari_nif !== "" || beneficiari_nom !== "")` AND `import_concedit > 0`.

**Clau de beneficiari:** S'usa `beneficiari_nif` quan no és buit; altrament `NOM:${beneficiari_nom}` per a registres sense NIF.

**NIFs emmascarats:** Alguns NIFs contenen `****`. Usar `buildBeneficiariIdentityKey(nif, nom)` de `src/lib/beneficiari-identity.ts` per construir claus consistents, i `buildBeneficiariHref(nif, nom)` per generar links amb `?name=` per a NIFs emmascarats.

---

## Capa de consultes (`src/lib/api.ts`)

**No hi ha xarxa en runtime.** Totes les funcions fan operacions pures sobre l'array en memòria (`getSubvencions()`). No hi ha SQL ni crides HTTP.

### Estadístiques globals

| Funció | Retorna |
|--------|---------|
| `fetchTotalSubvencions()` | Nombre total de subvencions concedides |
| `fetchTotalAmount()` | Import total concedit (€) |
| `fetchUniqueBeneficiaris()` | Nombre de beneficiaris únics |
| `fetchYearlyTrend()` | `YearlyAggregation[]` — `{ year, total, num_subvencions }` per any |

### Beneficiaris

| Funció | Paràmetres rellevants | Descripció |
|--------|-----------------------|------------|
| `fetchTopBeneficiaris(limit, opts?)` | `minYear`, `maxYear`, `organ` | Top beneficiaris per import total |
| `fetchBeneficiaris(offset, limit, search?, sort?)` | `sort`: `total-desc/asc`, `count-desc/asc`, `name-asc/desc`, `current_year-desc/asc` | Llista paginada i buscable |
| `fetchBeneficiarisCount(search?)` | — | Total de beneficiaris |
| `fetchBeneficiariIdsPage(offset, limit)` | — | IDs per a static generation |
| `fetchBeneficiariDetail(id, name?)` | — | `{ beneficiari: BeneficiariAggregation, yearly: BeneficiariYearAggregation[] }` |
| `fetchBeneficiariSubvencions(id, name?, offset, limit)` | — | Subvencions d'un beneficiari (data desc) |
| `fetchBeneficiariSubvencionsCount(id, name?)` | — | Nombre de subvencions |
| `fetchBeneficiariLastGrantDate(id, name?)` | — | Última data de concessió |
| `fetchBeneficiariTopOrgans(id, name?, limit)` | — | Òrgans que més han subvencionat el beneficiari |

### Òrgans concedents

| Funció | Paràmetres rellevants | Descripció |
|--------|-----------------------|------------|
| `fetchTopOrgans(limit, opts?)` | `minYear`, `maxYear` | Top òrgans per import total |
| `fetchOrgans(offset, limit, search?, opts?)` | `includeCurrentYear`, `sort` | Llista paginada d'òrgans |
| `fetchOrgansCount(search?)` | — | Total d'òrgans |
| `fetchOrganNamesPage(offset, limit)` | — | Noms per a static generation |
| `fetchOrganDetail(organ)` | `organ`: nom exacte | `{ organ: OrganAggregation, yearly: OrganYearAggregation[] }` |
| `fetchOrganSubvencions(organ, offset, limit, filters?)` | `filters.year` | Subvencions d'un òrgan |
| `fetchOrganRecentSubvencions(organ, limit)` | — | Subvencions recents |
| `fetchOrganSubvencionsCount(organName)` | — | Nombre de subvencions |
| `fetchOrganLastGrantDate(organ)` | — | Última data de concessió |
| `fetchOrganTopBeneficiaris(organ, limit)` | — | Beneficiaris principals de l'òrgan |

### Explorador de subvencions

```ts
fetchSubvencions(filters: SubvencioFilters): Promise<Subvencio[]>
fetchSubvencionsCount(filters: SubvencioFilters): Promise<number>
```

**`SubvencioFilters`:**

| Paràmetre | Tipus | Descripció |
|-----------|-------|------------|
| `year` | `string` | Filtre per any |
| `departament` | `string` | Filtre per nom exacte de l'òrgan |
| `instrument` | `string` | Filtre per instrument exacte |
| `amountMin` | `string` | Import mínim (€) |
| `amountMax` | `string` | Import màxim (€) |
| `nif` | `string` | Filtre per NIF/CIF exacte |
| `beneficiari_nom` | `string` | Cerca parcial (case-insensitive) al nom del beneficiari |
| `convocatoria` | `string` | Cerca parcial al nom de la convocatòria |
| `search` | `string` | Cerca parcial a `convocatoria`, `beneficiari_nom`, `departament`, `codi_concessio` |
| `page` | `number` | Pàgina (1-indexed) |
| `pageSize` | `number` | Mida (default: 50) |
| `orderBy` | `string` | `"date"` o string que contingui `"import"` |
| `orderDir` | `"ASC" \| "DESC"` | Ordre |

### Persones (via BORME)

```ts
fetchSubvencionsByBeneficiaris(filters: BeneficiariSubvencioFilters): Promise<Subvencio[]>
fetchSubvencionsByBeneficiarisCount(filters): Promise<number>
fetchSubvencionsByBeneficiarisSummary(filters): Promise<{ total: number; totalAmount: number }>
```

**`BeneficiariSubvencioFilters`:**

| Paràmetre | Descripció |
|-----------|------------|
| `nifs` | Array de NIFs |
| `names` | Array de noms parcials |
| `nifDateWindows` | Finestres temporals per NIF: `[{ nif, dateFrom?, dateTo? }]` |
| `departament` | Filtre per òrgan (exacte) |
| `dateFrom` / `dateTo` | Filtre global de dates (ISO: `YYYY-MM-DD`) |
| `page`, `pageSize` | Paginació |
| `orderDir` | `"ASC"` o `"DESC"` per data |

### Distribució per instrument

```ts
fetchInstrumentDistribution(): Promise<InstrumentAggregation[]>
```

---

## API HTTP (`/api/`)

Totes les rutes retornen `{ data, total? }` en JSON (GET) o CSV si `format=csv`. Caché: `s-maxage=21600` (6 h), `stale-while-revalidate=86400` (24 h).

### `GET /api/subvencions`

| Paràmetre | Descripció |
|-----------|------------|
| `year` | Any |
| `departament` | Nom exacte de l'òrgan |
| `instrument` | Instrument exacte |
| `amountMin` / `amountMax` | Import mínim/màxim |
| `nif` | NIF exacte |
| `beneficiari_nom` | Cerca parcial per nom de beneficiari |
| `convocatoria` | Cerca parcial per convocatòria |
| `search` | Cerca global |
| `page` | Pàgina (default: 1) |
| `sort` | `date-desc` (default), `date-asc`, `amount-desc`, `amount-asc` |
| `format` | `csv` per descarregar |

**Resposta JSON:** `{ data: Subvencio[], total: number }`

### `GET /api/beneficiaris`

| Paràmetre | Descripció |
|-----------|------------|
| `search` | Cerca per nom o NIF (mínim 2 caràcters) |
| `page` | Pàgina (default: 1) |
| `includeTotal` | `0` per ometre el camp `total` |
| `format` | `csv` per descarregar |

**Resposta JSON:** `{ data: BeneficiariAggregation[], total?: number }`

### `GET /api/beneficiaris/[nif]/subvencions`

| Paràmetre | Descripció |
|-----------|------------|
| `page` | Pàgina |
| `sort` | `date-desc` (default), `date-asc`, `amount-desc`, `amount-asc` |
| `organ` | Filtre per departament (exacte) |

**Resposta JSON:** `{ data: Subvencio[], total: number }`

### `GET /api/organismes`

| Paràmetre | Descripció |
|-----------|------------|
| `search` | Cerca per nom (mínim 2 caràcters) |
| `page` | Pàgina (default: 1) |
| `limit` | Mida de pàgina (màx. 100, default: 50) |
| `includeTotal` | `0` per ometre el `total` |
| `includeCurrentYear` | `0` per ometre `total_current_year` |
| `format` | `csv` per descarregar |

**Resposta JSON:** `{ data: OrganAggregation[], total?: number }`

---

## Valors de referència

### Instruments (`instrument`)

Valors habituals observats al dataset:
- `SUBVENCIÓ i LLIURAMENT DINERARI SENSE CONTRAPRESTACIÓ`
- `SUBVENCIÓ`
- `AJUT`
- `BECA`
- `PREMI`

### Qualitat de dades

- El camp `bases_reguladores` pot contenir URLs `file:///` (artefacte de la font) en lloc d'URLs BOIB públiques. La UI usa `getPublicationUrl()` per sanititzar-lo.
- Alguns beneficiaris no publiquen NIF (persones físiques amb NIF emmascarat `****8850*`). En aquest cas s'usa `NOM:nom_beneficiari` com a clau interna.
- La cobertura és completa per als organismes que publiquen al BDNS. Entitats locals (ajuntaments, consells insulars) poden no aparèixer si gestionen les seves subvencions per separat.
