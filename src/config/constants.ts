export const CAIB_CSV_URL =
  "https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e/resource/3b7c5819-57ec-47fe-8594-d3a0a1985e49/download/concessions_subvencions_ca.csv";

export const CAIB_DATASET_URL =
  "https://intranet.caib.es/opendatacataleg/dataset/fcdd06a9-bb2e-4b5b-bf3b-a3d48d208e6e";

// Data source is updated quarterly; 6h cache is fine for production.
export const REVALIDATE_SECONDS = 21600; // 6 hours cache
export const API_ROUTE_S_MAXAGE_SECONDS = 21600; // 6 hours CDN cache
export const API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS = 86400; // 24 hours

export const DEFAULT_PAGE_SIZE = 50;

export const SITE_NAME = "subvencions.ib";
export const SITE_DESCRIPTION =
  "Subvencions i ajuts públics a les Illes Balears: cercador de subvencions del Govern de les Illes Balears per beneficiari, organisme i persona.";
export const SITE_URL = "https://subvencions.ib";
export const GITHUB_URL = "https://github.com/gerardgimenezadsuar/subvencions-ib";
export const CREATOR_NAME = "Ciència de Dades";
export const CREATOR_URL = "https://cienciadedades.cat";

export const DATA_DISCLAIMER =
  "subvencions.ib és un visualitzador independent. Totes les dades provenen directament del portal de dades obertes del Govern de les Illes Balears (CAIB), sense modificació ni validació per part nostra. Els imports agregats són una suma directa dels registres publicats i poden no ser comparables ni sumables entre si. Per a dades oficials i verificades, consulteu directament el portal de dades obertes de la CAIB.";
