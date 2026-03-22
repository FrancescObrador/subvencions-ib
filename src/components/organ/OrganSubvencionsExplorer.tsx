"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { Subvencio } from "@/lib/types";
import SubvencionsTable from "@/components/tables/SubvencionsTable";
import Pagination from "@/components/ui/Pagination";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import { formatNumber } from "@/lib/utils";

const EMPTY_SUBVENCIONS: Subvencio[] = [];

interface Props {
  organName: string;
  initialSubvencions?: Subvencio[];
  totalSubvencions?: number;
}

type SortKey = "date-desc" | "date-asc" | "amount-desc" | "amount-asc";

export default function OrganSubvencionsExplorer({
  organName,
  initialSubvencions = EMPTY_SUBVENCIONS,
  totalSubvencions = 0,
}: Props) {
  const [subvencions, setSubvencions] = useState(initialSubvencions);
  const [total, setTotal] = useState(totalSubvencions);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortKey>("date-desc");
  const [beneficiariFilter, setBeneficiariFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController>(null);
  const debounceRef = useRef<NodeJS.Timeout>(null);

  const fetchData = useCallback(
    async (p: number, s: SortKey, search: string) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const params = new URLSearchParams({ departament: organName, page: String(p), sort: s });
        if (search.trim()) params.set("search", search.trim());
        const res = await fetch(`/api/subvencions?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Failed to fetch (${res.status})`);
        const json = await res.json();
        setSubvencions(json.data);
        setTotal(json.total);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        console.error("Error fetching organ subvencions:", err);
      } finally {
        setLoading(false);
      }
    },
    [organName]
  );

  useEffect(() => {
    if (initialSubvencions.length === 0) {
      fetchData(1, "date-desc", "");
    }
  }, [fetchData, initialSubvencions.length, organName]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handlePageChange = useCallback(
    (p: number) => {
      setPage(p);
      fetchData(p, sort, beneficiariFilter);
    },
    [fetchData, sort, beneficiariFilter]
  );

  const handleSortChange = useCallback(
    (newSort: SortKey) => {
      setSort(newSort);
      setPage(1);
      fetchData(1, newSort, beneficiariFilter);
    },
    [fetchData, beneficiariFilter]
  );

  const handleBeneficiariChange = useCallback(
    (value: string) => {
      setBeneficiariFilter(value);
      setPage(1);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => fetchData(1, sort, value), 400);
    },
    [fetchData, sort]
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-gray-900">Subvencions ({formatNumber(total)})</h2>
      </div>
      <div
        className={`bg-white rounded-lg border border-gray-100 shadow-sm ${
          loading ? "opacity-50" : ""
        }`}
      >
        <div className="border-b border-gray-100 px-3 py-3 sm:px-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              value={beneficiariFilter}
              onChange={(e) => handleBeneficiariChange(e.target.value)}
              placeholder="Filtrar per beneficiari..."
              className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400 sm:max-w-xs"
            />
            <div className="flex items-center gap-2">
              <label htmlFor="organ-subvencions-sort" className="text-xs text-gray-500">
                Ordenar per
              </label>
              <select
                id="organ-subvencions-sort"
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
