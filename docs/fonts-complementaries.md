# Fonts de dades de subvencions públiques a les Illes Balears

> Investigació realitzada el març de 2026. Actualitzat amb la font principal integrada.

---

## Resum executiu

| Font | API/Descàrrega | Format | Cobertura territorial | Valor afegit | Estat |
|------|:---:|--------|----------------------|:---:|:---:|
| **CAIB dades obertes (subvencions)** | ✅ CSV directe | CSV | CAIB + sector instrumental | ⭐⭐⭐⭐ | ✅ **Integrat** |
| BDNS (Ministerio Hacienda) | ✅ REST API | JSON/CSV | Totes les AAPP Balears | ⭐⭐⭐⭐⭐ | Pendent |
| Portal Transparència CAIB | ✅ CSV/Excel per any | CSV, XLSX | CAIB + sector instrumental | ⭐⭐ (solapament) | No necessari |
| BOIB | Parcial (RSS) | HTML/RSS | CAIB | ⭐ | Molt alt cost |
| Consells Insulars (directe) | Parcial | — | Cada Consell | ⭐ | Via BDNS |

---

## 1. CAIB — Catàleg de Dades Obertes ✅ INTEGRAT

**URL:** `https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e`
**Descàrrega directa (CA):** `https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e/resource/3b7c5819-57ec-47fe-8594-d3a0a1985e49/download/concessions_subvencions_ca.csv`

### Dades disponibles
- Totes les subvencions i ajuts concedits per la CAIB i publicats al BDNS
- Cobertura: Govern de les Illes Balears i sector públic instrumental
- Camps: `Departament;Convocatòria;Bases reguladores;Codi de concessió;Data de concessió;CIF/NIF Beneficiari;Nom Beneficiari;Import;Instrument`
- ~86.000 registres (a gener 2026), ~29.8 MB
- Actualització: trimestral

### Qualitat de dades
- Imports: floats directes (sense format espanyol)
- NIFs de persones físiques emmascarats: `****8850*`
- Camp `Bases reguladores` pot contenir `file:///` local paths en lloc d'URLs públiques (artefacte de la font)
- No inclou Consells Insulars ni ajuntaments (entitats separades del Govern Balear)

### Estat: **Completat** — integrat a `scripts/ingest.mjs`, dades a `data/caib/subvencions.json`

---

## 2. BDNS — Base de Dades Nacional de Subvencions (prioritat futura)

**Portal públic:** https://www.pap.hacienda.gob.es/bdnstrans/GE/es/index
**Concessions Illes Balears:** https://www.pap.hacienda.gob.es/bdnstrans/GE/es/concesiones?comunidadAutonoma=09

### Dades disponibles
- **Totes les administracions públiques** de les Illes Balears: CAIB, Consell de Mallorca, Consell de Menorca, Consell d'Eivissa, Consell de Formentera, ajuntaments
- Camps: NIF beneficiari, nom beneficiari, import concedit, any, òrgan concedent, finalitat, base reguladora, codi BDNS
- Filtre per CA: `comunidadAutonoma=09`

### API / descàrrega
- REST API amb filtres per CA, administració, any, finalitat
- Formats: JSON, CSV, Excel

### Valor afegit vs. dataset actual
La CAIB CSV actual **no inclou** Consells Insulars ni ajuntaments. La BDNS cobriria totes les AAPP de les Illes Balears en una sola font. Possible substitució o complement del dataset actual.

### Complexitat d'integració: Baixa-Mitjana (API REST, cal explorar paginació i volum)

---

## 3. Portal de Transparència CAIB (per anys)

**URL:** https://www.caib.es/sites/transparencia/ca/concessions_de_subvencions/

### Dades disponibles
- Mateixa font que el catàleg de dades obertes, però partida per any
- Formats: CSV, Excel, ODF per any (2022, 2023, 2024, 2025)
- Amounts amb format espanyol de milers (`69.073,72 €`) — menys adequat per ingestió programàtica

### Estat: **No necessari** — el dataset del catàleg obert és equivalent i més adequat (CSV únic, floats directes)

---

## 4. BOIB (Butlletí Oficial de les Illes Balears)

**URL:** https://www.caib.es/eboibfront/

### Dades disponibles
- Convocatòries, resolucions de concessió, bases reguladores
- Dataset dades obertes: RSS parcial (últimes publicacions), actualitzat diàriament

### Estat: **No prioritari** — contingut HTML/PDF no estructurat, molt alt cost d'integració

---

## 5. Consells Insulars — Portals propis

### Via BDNS (recomanat)
La via recomanada per als Consells Insulars és la BDNS (punt 2), que consolida totes les administracions en una sola font.

### Portals directes (baix valor afegit)
- Consell de Mallorca: https://transparencia.conselldemallorca.cat/
- Consell de Menorca: https://transparencia.cime.es/
- Consell d'Eivissa: https://transparencia.conselldeivissa.es/
- Consell de Formentera: https://consellinsulardeformentera.cat/

---

## 6. Model de referència: subvencions.cat (RAISC)

**URL:** https://subvencions.cat
**Font:** RAISC (Registre de subvencions i ajuts de Catalunya), Intervenció General de la Generalitat de Catalunya

### Avís de qualitat de dades (model per a subvencions.ib)
> "subvencions.cat és un visualitzador independent. Totes les dades provenen directament del RAISC [...] sense modificació ni validació per part nostra. Els imports agregats són una suma directa dels registres publicats i poden no ser comparables ni sumables entre si: el RAISC no garanteix la cobertura completa de totes les entitats del sector públic, alguns organismes s'han anat incorporant gradualment, i la cobertura és parcial per a anys anteriors a 2017."

**Avís adaptat per a subvencions.ib (implementat a `constants.ts`):**
> "subvencions.ib és un visualitzador independent. Totes les dades provenen directament del portal de dades obertes del Govern de les Illes Balears (CAIB), sense modificació ni validació per part nostra. Els imports agregats són una suma directa dels registres publicats i poden no ser comparables ni sumables entre si. Per a dades oficials i verificades, consulteu directament el portal de dades obertes de la CAIB."

### Diferències clau RAISC vs. dataset CAIB

| Aspecte | RAISC (subvencions.cat) | CAIB (subvencions.ib) |
|---------|-------------------------|----------------------|
| Cobertura | Totes les AAPP de Catalunya | Govern Balear + sector instrumental |
| Consells insulars | Inclosos | ❌ No inclosos (via BDNS) |
| Ajuntaments | Inclosos | ❌ No inclosos (via BDNS) |
| Volum | ~19.5 M registres historics | ~86.000 registres (a gener 2026) |
| Cobertura temporal | Des de 2016 | Disponible al catàleg des de ~2019 |

---

## Recomanació prioritària pendent

### Integrar BDNS per cobrir Consells Insulars i ajuntaments

La limitació principal del dataset actual és que **no inclou les subvencions dels Consells Insulars ni dels ajuntaments**. La BDNS resoldria això amb cobertura completa de totes les AAPP de les Illes Balears.

Passos:
1. Explorar l'API BDNS amb filtre `comunidadAutonoma=09`
2. Avaluar si la BDNS pot substituir completament el CSV CAIB (solapament esperat alt)
3. Si la BDNS és substitució directa: actualitzar `scripts/ingest.mjs` per consumir l'API BDNS
4. Si és complement: afegir camp `font` als registres per distingir CAIB vs. BDNS

**Referència:** https://www.pap.hacienda.gob.es/bdnstrans/GE/es/concesiones?comunidadAutonoma=09
