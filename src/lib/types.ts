export interface Subvencio {
  departament: string;
  convocatoria: string;
  bases_reguladores: string;
  codi_concessio: string;
  data_concessio: string;
  beneficiari_nif: string;
  beneficiari_nom: string;
  import_concedit: string; // stored as string for UI compat
  instrument: string;
  year: number;
}

export interface BeneficiariAggregation {
  beneficiari_nif: string;
  beneficiari_nom: string;
  total: string;
  num_subvencions: string;
  total_current_year?: string;
}

export interface OrganAggregation {
  departament: string;
  total: string;
  num_subvencions: string;
  total_current_year?: string;
}

export interface YearlyAggregation {
  year: string;
  total: string;
  num_subvencions: string;
}

export interface BeneficiariYearAggregation {
  beneficiari_nom: string;
  beneficiari_nif: string;
  year: string;
  total: string;
  num_subvencions: string;
}

export interface OrganYearAggregation {
  departament: string;
  year: string;
  total: string;
  num_subvencions: string;
}

export interface InstrumentAggregation {
  instrument: string;
  total: string; // count
  amount: string;
}

// ---------------------------------------------------------------------------
// Legacy types kept for backward compatibility (persones, contractes pages)
// ---------------------------------------------------------------------------

/**
 * Contract type — kept for the persones pages and legacy contractes explorer
 * which are not being migrated as part of the subvencions rewrite.
 */
export interface Contract {
  codi_expedient?: string;
  denominacio?: string;
  nom_organ?: string;
  denominacio_adjudicatari?: string;
  identificacio_adjudicatari?: string;
  data_adjudicacio_contracte?: string;
  data_formalitzacio_contracte?: string;
  data_publicacio_anunci?: string;
  import_adjudicacio_sense?: string;
  import_adjudicacio_amb_iva?: string;
  tipus_contracte?: string;
  procediment?: string;
  numero_lot?: string;
  enllac_publicacio?: { url: string } | string;
  es_pime?: string;
  financiacio_ue?: string;
  ofertes_rebudes?: number;
}

/**
 * CompanyAggregation is kept for the bar chart component (CompanyBarChart).
 * On the subvencions site we map BeneficiariAggregation → CompanyAggregation
 * before passing to the chart.
 */
export interface CompanyAggregation {
  identificacio_adjudicatari: string;
  denominacio_adjudicatari: string;
  total: string;
  num_contracts: string;
  total_current_year?: string;
}

/** Used by the analisi page (ThresholdChart). */
export interface ThresholdBucket {
  bucket: string;
  count: number;
  range_start?: number;
  range_end?: number;
}

/** Used by the analisi page (MinorShareTrendChart). */
export interface MinorShareYear {
  year: string;
  minorShare: number;
  totalAmount: number;
  minorAmount: number;
}

export interface SubvencioFilters {
  year?: string;
  departament?: string;
  instrument?: string;
  amountMin?: string;
  amountMax?: string;
  nif?: string;
  beneficiari_nom?: string;
  convocatoria?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  orderBy?: string;
  orderDir?: "ASC" | "DESC";
}
