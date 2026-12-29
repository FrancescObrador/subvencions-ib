export const CAIB_CSV_URL =
  "https://intranet.caib.es/opendatacataleg/files/dataset/transparencia/TRA__concessions_subvencions_ca.csv";

export const CAIB_DATASET_URL =
  "https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e";

// Data source is updated quarterly; 6h cache is fine for production.
export const REVALIDATE_SECONDS = 21600; // 6 hours cache
export const API_ROUTE_S_MAXAGE_SECONDS = 21600; // 6 hours CDN cache
export const API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS = 86400; // 24 hours

export const DEFAULT_PAGE_SIZE = 50;

export const SITE_NAME = "subvencions.ib";
export const SITE_DESCRIPTION =
  "Subvencions i ajuts públics a les Illes Balears: cercador de subvencions del Govern de les Illes Balears per beneficiari, organisme i convocatòria.";
export const SITE_URL = "https://subvencions-ib.vercel.app";
// AGPL-3.0 s.13: must point to the source of this modified version.
export const GITHUB_URL = "https://github.com/FrancescObrador/subvencions-ib";
export const UPSTREAM_URL = "https://github.com/gerardgimenezadsuar/contractes-cat";
export const MAINTAINER_NAME = "FrancescObrador";
export const MAINTAINER_URL = "https://github.com/FrancescObrador";
export const DATA_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

export const DATA_DISCLAIMER =
  "subvencions.ib és un visualitzador independent. Totes les dades provenen directament del portal de dades obertes del Govern de les Illes Balears (CAIB). Les hem reorganitzat i hem anonimitzat les persones físiques; no les hem validat. Els imports agregats són una suma directa dels registres publicats i poden no ser comparables ni sumables entre si. Per a dades oficials i verificades, consulteu directament el portal de dades obertes de la CAIB.";

/** BORME person pages and cross-entity lookups are disabled by default until legal review. */
export function isPersonPagesEnabled(): boolean {
  return process.env.ENABLE_BORME_PERSON_PAGES === "true";
}
