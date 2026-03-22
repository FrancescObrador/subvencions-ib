"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import type { BeneficiariAggregation } from "@/lib/types";
import { formatCurrency, formatNumber } from "@/lib/utils";
import SearchInput from "@/components/ui/SearchInput";
import Pagination from "@/components/ui/Pagination";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import { buildBeneficiariHref } from "@/lib/beneficiari-identity";

interface Props {
  initialData: BeneficiariAggregation[];
  initialTotal: number;
  initialSearch: string;
  initialPage: number;
}

export default function BeneficiarisTable({
  initialData,
  initialTotal,
  initialSearch,
  initialPage,
}: Props) {
  const [data, setData] = useState(initialData);
  const [total, setTotal] = useState(initialTotal);
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const totalDebounceRef = useRef<NodeJS.Timeout | null>(null);

  const fetchData = useCallback(async (s: string, p: number, includeTotal = true) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (s) params.set("search", s);
      params.set("page", String(p));
      if (!includeTotal) params.set("includeTotal", "0");

      const res = await fetch(`/api/beneficiaris?${params.toString()}`, {
        signal: controller.signal,
      });
      const json = await res.json();
      setData(json.data);
      if (typeof json.total === "number") setTotal(json.total);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      console.error("Error fetching beneficiaris:", err);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  const updateUrl = useCallback((s: string, p: number) => {
    const params = new URLSearchParams();
    if (s) params.set("search", s);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    const url = qs ? `/beneficiaris?${qs}` : "/beneficiaris";
    window.history.replaceState(null, "", url);
  }, []);

  const handleSearch = useCallback(
    (value: string) => {
      setSearch(value);
      setPage(1);
      updateUrl(value, 1);
      if (totalDebounceRef.current) clearTimeout(totalDebounceRef.current);

      fetchData(value, 1, false);

      totalDebounceRef.current = setTimeout(() => {
        fetchData(value, 1, true);
      }, 700);
    },
    [fetchData, updateUrl]
  );

  const handlePageChange = useCallback(
    (p: number) => {
      setPage(p);
      updateUrl(search, p);
      if (totalDebounceRef.current) clearTimeout(totalDebounceRef.current);
      fetchData(search, p, true);
    },
    [fetchData, search, updateUrl]
  );

  useEffect(() => {
    return () => {
      if (totalDebounceRef.current) clearTimeout(totalDebounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  return (
    <div>
      <div className="mb-4 max-w-md">
        <SearchInput
          placeholder="Cerca beneficiari per nom o NIF..."
          value={search}
          onChange={handleSearch}
          debounceMs={550}
          loading={loading}
          loadingText="Filtrant beneficiaris..."
        />
      </div>

      <div className="mb-4 flex justify-end">
        <a
          href={`/api/beneficiaris?${new URLSearchParams({
            ...(search ? { search } : {}),
            page: String(page),
            format: "csv",
          }).toString()}`}
          className="inline-flex items-center rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          Exporta CSV (vista actual)
        </a>
      </div>

      <div className={`hidden md:block transition-opacity ${loading ? "opacity-50" : ""}`}>
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="w-12 text-left py-3 px-4 font-medium text-gray-500">#</th>
              <th className="text-left py-3 px-4 font-medium text-gray-500">Beneficiari</th>
              <th className="w-44 text-left py-3 px-4 font-medium text-gray-500">NIF</th>
              <th className="w-36 text-right py-3 px-4 font-medium text-gray-500">Any actual</th>
              <th className="w-36 text-right py-3 px-4 font-medium text-gray-500">Import total</th>
              <th className="w-28 text-right py-3 px-4 font-medium text-gray-500">Subvencions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((beneficiari, idx) => {
              const totalAmount = parseFloat(beneficiari.total);
              const currentYearAmount = parseFloat(beneficiari.total_current_year || "0");
              const numSubvencions = parseInt(beneficiari.num_subvencions, 10);
              const rank = (page - 1) * DEFAULT_PAGE_SIZE + idx + 1;

              return (
                <tr
                  key={`${beneficiari.beneficiari_nif}-${beneficiari.beneficiari_nom}-${idx}`}
                  className="border-b border-gray-100 hover:bg-gray-50"
                >
                  <td className="py-3 px-4 text-gray-400">{rank}</td>
                  <td className="py-3 px-4 break-words">
                    <Link
                      href={buildBeneficiariHref(beneficiari.beneficiari_nif, beneficiari.beneficiari_nom)}
                      className="text-gray-900 hover:underline font-medium break-words"
                    >
                      {beneficiari.beneficiari_nom}
                    </Link>
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex rounded-md bg-gray-100 px-2 py-1 text-[11px] font-mono text-gray-700">
                      {beneficiari.beneficiari_nif}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-medium">
                    {formatCurrency(currentYearAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-medium">
                    {formatCurrency(totalAmount)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {formatNumber(numSubvencions)}
                  </td>
                </tr>
              );
            })}
            {data.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-500">
                  No s&apos;han trobat resultats.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className={`md:hidden space-y-2 transition-opacity ${loading ? "opacity-50" : ""}`}>
        {data.map((beneficiari, idx) => {
          const totalAmount = parseFloat(beneficiari.total);
          const currentYearAmount = parseFloat(beneficiari.total_current_year || "0");
          const numSubvencions = parseInt(beneficiari.num_subvencions, 10);
          const rank = (page - 1) * DEFAULT_PAGE_SIZE + idx + 1;

          return (
            <article
              key={`m-${beneficiari.beneficiari_nif}-${beneficiari.beneficiari_nom}-${idx}`}
              className="rounded-lg border border-gray-200 bg-white p-3"
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={buildBeneficiariHref(beneficiari.beneficiari_nif, beneficiari.beneficiari_nom)}
                    className="text-sm font-semibold text-gray-900 hover:underline break-words"
                  >
                    {beneficiari.beneficiari_nom}
                  </Link>
                </div>
                <span className="shrink-0 rounded bg-gray-50 px-2 py-0.5 text-xs text-gray-500">
                  #{rank}
                </span>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                <span className="inline-flex rounded-md bg-gray-100 px-2 py-1 text-[11px] font-mono text-gray-700">
                  {beneficiari.beneficiari_nif}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-gray-500">Any actual</p>
                  <p className="font-medium text-gray-900">{formatCurrency(currentYearAmount)}</p>
                </div>
                <div>
                  <p className="text-gray-500">Import total</p>
                  <p className="font-medium text-gray-900">{formatCurrency(totalAmount)}</p>
                </div>
                <div>
                  <p className="text-gray-500">Subvencions</p>
                  <p className="font-medium text-gray-900">{formatNumber(numSubvencions)}</p>
                </div>
              </div>
            </article>
          );
        })}
        {data.length === 0 && !loading && (
          <div className="py-8 text-center text-sm text-gray-500">
            No s&apos;han trobat resultats.
          </div>
        )}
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
