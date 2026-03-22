"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { Subvencio } from "@/lib/types";
import SubvencionsTable from "@/components/tables/SubvencionsTable";
import Pagination from "@/components/ui/Pagination";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import { formatNumber } from "@/lib/utils";

interface Props {
  nif: string;
  beneficiariNom?: string;
  initialSubvencions: Subvencio[];
  totalSubvencions: number;
}

type SortKey = "date-desc" | "date-asc" | "amount-desc" | "amount-asc";

export default function BeneficiariSubvencionsExplorer({
  nif,
  beneficiariNom,
  initialSubvencions,
  totalSubvencions,
}: Props) {
  const [subvencions, setSubvencions] = useState(initialSubvencions);
  const [total, setTotal] = useState(totalSubvencions);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortKey>("date-desc");
  const [organFilter, setOrganFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController>(null);
  const debounceRef = useRef<NodeJS.Timeout>(null);
  const hasFetched = useRef(false);

  const fetchData = useCallback(
    async (p: number, s: SortKey, organ: string) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const params = new URLSearchParams({ nif, page: String(p), sort: s });
        if (beneficiariNom) params.set("beneficiari_nom", beneficiariNom);
        if (organ.trim()) params.set("departament", organ.trim());
        const res = await fetch(`/api/beneficiaris/${encodeURIComponent(nif)}/subvencions?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Failed to fetch (${res.status})`);
        const json = await res.json();
        setSubvencions(json.data);
        setTotal(json.total);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        console.error("Error fetching beneficiari subvencions:", err);
      } finally {
        setLoading(false);
      }
    },
    [nif, beneficiariNom]
  );

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handlePageChange = useCallback(
    (p: number) => {
      setPage(p);
      fetchData(p, sort, organFilter);
    },
    [fetchData, sort, organFilter]
  );

  const handleSortChange = useCallback(
    (newSort: SortKey) => {
      setSort(newSort);
      setPage(1);
      hasFetched.current = true;
      fetchData(1, newSort, organFilter);
    },
    [fetchData, organFilter]
  );

  const handleOrganChange = useCallback(
    (value: string) => {
      setOrganFilter(value);
      setPage(1);
      hasFetched.current = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => fetchData(1, sort, value), 400);
    },
    [fetchData, sort]
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-gray-900">
          Subvencions ({formatNumber(total)})
        </h2>
      </div>
      <div
        className={`bg-white rounded-lg border border-gray-100 shadow-sm ${
          loading ? "opacity-50" : ""
        }`}
      >
        {/* Sort & filter controls */}
        <div className="border-b border-gray-100 px-3 py-3 sm:px-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              value={organFilter}
              onChange={(e) => handleOrganChange(e.target.value)}
              placeholder="Filtrar per departament..."
              className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400 sm:max-w-xs"
            />
            <div className="flex items-center gap-2">
              <label htmlFor="beneficiari-subvencions-sort" className="text-xs text-gray-500">
                Ordenar per
              </label>
              <select
                id="beneficiari-subvencions-sort"
                value={sort}
                onChange={(e) => handleSortChange(e.target.value as SortKey)}
                className="rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700"
              >
                <option value="date-desc">Data (més recents)</option>
                <option value="date-asc">Data (més antigues)</option>
                <option value="amount-desc">Import (més alt)</option>
                <option value="amount-asc">Import (més baix)</option>
              </select>
            </div>
          </div>
        </div>

        <SubvencionsTable subvencions={subvencions} />
      </div>
      <Pagination
        currentPage={page}
        totalItems={total}
        pageSize={DEFAULT_PAGE_SIZE}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
