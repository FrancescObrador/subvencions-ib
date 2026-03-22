"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { Subvencio } from "@/lib/types";
import SubvencionsTable from "@/components/tables/SubvencionsTable";
import Pagination from "@/components/ui/Pagination";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import { formatNumber } from "@/lib/utils";

const EMPTY_SUBVENCIONS: Subvencio[] = [];

const EMPTY_FILTERS = {
  year: "",
  departament: "",
  instrument: "",
  amountMin: "",
  amountMax: "",
  search: "",
};

interface Props {
  initialFilters?: typeof EMPTY_FILTERS;
  initialPage?: number;
  initialSubvencions?: Subvencio[];
  initialTotal?: number;
}

export default function SubvencioExplorer({
  initialFilters = EMPTY_FILTERS,
  initialPage = 1,
  initialSubvencions = EMPTY_SUBVENCIONS,
  initialTotal = 0,
}: Props) {
  const [filters, setFilters] = useState(initialFilters);
  const [subvencions, setSubvencions] = useState<Subvencio[]>(initialSubvencions);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout>(null);
  const abortRef = useRef<AbortController>(null);
  const latestReqIdRef = useRef(0);

  const fetchData = useCallback(
    async (f: typeof EMPTY_FILTERS, p: number) => {
      const reqId = ++latestReqIdRef.current;
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (f.year) params.set("year", f.year);
        if (f.departament) params.set("departament", f.departament);
        if (f.instrument) params.set("instrument", f.instrument);
        if (f.amountMin) params.set("amountMin", f.amountMin);
        if (f.amountMax) params.set("amountMax", f.amountMax);
        if (f.search) params.set("search", f.search);
        params.set("page", String(p));

        const res = await fetch(`/api/subvencions?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          const errorText = await res.text();
          throw new Error(
            `Failed to fetch subvencions (${res.status}): ${errorText.slice(0, 200)}`
          );
        }
        const json = await res.json();
        if (reqId !== latestReqIdRef.current) return;
        setSubvencions(json.data);
        setTotal(json.total);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        console.error("Error fetching subvencions:", err);
      } finally {
        if (reqId === latestReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  const buildQueryString = useCallback((f: typeof EMPTY_FILTERS, p: number) => {
    const params = new URLSearchParams();
    if (f.year) params.set("year", f.year);
    if (f.departament) params.set("departament", f.departament);
    if (f.instrument) params.set("instrument", f.instrument);
    if (f.amountMin) params.set("amountMin", f.amountMin);
    if (f.amountMax) params.set("amountMax", f.amountMax);
    if (f.search) params.set("search", f.search);
    if (p > 1) params.set("page", String(p));
    return params.toString();
  }, []);

  const updateUrl = useCallback(
    (f: typeof EMPTY_FILTERS, p: number) => {
      const qs = buildQueryString(f, p);
      const url = qs ? `/subvencions?${qs}` : "/subvencions";
      window.history.replaceState(null, "", url);
    },
    [buildQueryString]
  );

  const handleCopyShareLink = useCallback(async () => {
    const qs = buildQueryString(filters, page);
    const url = `${window.location.origin}${qs ? `/subvencions?${qs}` : "/subvencions"}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1500);
    } catch (err) {
      console.error("Error copying share link:", err);
    }
  }, [buildQueryString, filters, page]);

  useEffect(() => {
    if (initialSubvencions.length === 0) {
      fetchData(filters, page);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterChange = useCallback(
    (key: string, value: string) => {
      const newFilters = { ...filters, [key]: value };
      setFilters(newFilters);
      setPage(1);
      updateUrl(newFilters, 1);

      // Debounce text inputs
      if (key === "search" || key === "departament" || key === "instrument" || key === "amountMin" || key === "amountMax") {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => fetchData(newFilters, 1), 400);
      } else {
        fetchData(newFilters, 1);
      }
    },
    [filters, fetchData, updateUrl]
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleReset = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
    updateUrl(EMPTY_FILTERS, 1);
    fetchData(EMPTY_FILTERS, 1);
  }, [fetchData, updateUrl]);

  const handlePageChange = useCallback(
    (p: number) => {
      setPage(p);
      updateUrl(filters, p);
      fetchData(filters, p);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [filters, fetchData, updateUrl]
  );

  const hasActiveFilters = Object.values(filters).some((v) => v !== "");
  const exportParams = new URLSearchParams();
  if (filters.year) exportParams.set("year", filters.year);
  if (filters.departament) exportParams.set("departament", filters.departament);
  if (filters.instrument) exportParams.set("instrument", filters.instrument);
  if (filters.amountMin) exportParams.set("amountMin", filters.amountMin);
  if (filters.amountMax) exportParams.set("amountMax", filters.amountMax);
  if (filters.search) exportParams.set("search", filters.search);
  exportParams.set("page", String(page));
  exportParams.set("format", "csv");

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 2007 }, (_, i) => String(currentYear - i));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
      <aside>
        {/* Mobile filter toggle */}
        <button
          onClick={() => setFiltersOpen(!filtersOpen)}
          className="lg:hidden w-full flex items-center justify-between bg-white rounded-lg border border-gray-100 shadow-sm px-4 py-3 mb-2 text-sm font-medium text-gray-700"
        >
          <span>Filtres{hasActiveFilters ? " (actius)" : ""}</span>
          <svg
            className={`w-4 h-4 transition-transform ${filtersOpen ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        <div className={`${filtersOpen ? "block" : "hidden"} lg:block`}>
          <div className="bg-white rounded-lg border border-gray-100 shadow-sm p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">Filtres</h3>
              {hasActiveFilters && (
                <button
                  onClick={handleReset}
                  className="text-xs text-gray-500 hover:text-gray-900 underline"
                >
                  Restablir
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Any</label>
              <select
                value={filters.year}
                onChange={(e) => handleFilterChange("year", e.target.value)}
                className="w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-gray-400"
              >
                <option value="">Tots els anys</option>
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Departament</label>
              <input
                type="text"
                value={filters.departament}
                onChange={(e) => handleFilterChange("departament", e.target.value)}
                placeholder="Cerca departament..."
                className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Instrument</label>
              <input
                type="text"
                value={filters.instrument}
                onChange={(e) => handleFilterChange("instrument", e.target.value)}
                placeholder="Cerca instrument..."
                className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Import mínim (€)</label>
              <input
                type="number"
                value={filters.amountMin}
                onChange={(e) => handleFilterChange("amountMin", e.target.value)}
                placeholder="0"
                min="0"
                className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Import màxim (€)</label>
              <input
                type="number"
                value={filters.amountMax}
                onChange={(e) => handleFilterChange("amountMax", e.target.value)}
                placeholder="Sense límit"
                min="0"
                className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Cerca lliure</label>
              <input
                type="text"
                value={filters.search}
                onChange={(e) => handleFilterChange("search", e.target.value)}
                placeholder="Beneficiari, convocatòria..."
                className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
              />
            </div>
          </div>
        </div>
      </aside>

      <div>
        <div className="mb-4 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <p className="text-sm text-gray-500">
            {loading ? "Carregant..." : `${formatNumber(total)} subvencions trobades`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/subvencions?${exportParams.toString()}`}
              className="inline-flex items-center rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Exporta CSV (vista actual)
            </a>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              {shareCopied ? "Enllaç copiat" : "Copia enllaç"}
            </button>
          </div>
        </div>

        <div
          className={`bg-white rounded-lg border border-gray-100 shadow-sm ${
            loading ? "opacity-50" : ""
          }`}
        >
          <SubvencionsTable subvencions={subvencions} />
        </div>

        <Pagination
          currentPage={page}
          totalItems={total}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={handlePageChange}
        />
      </div>
    </div>
  );
}
