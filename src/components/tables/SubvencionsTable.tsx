"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Subvencio } from "@/lib/types";
import {
  formatCurrencyFull,
  formatDate,
  getPublicationUrl,
} from "@/lib/utils";
import { ANONYMOUS_ID, buildBeneficiariHref } from "@/lib/beneficiari-identity";

interface Props {
  subvencions: Subvencio[];
  enableDateSort?: boolean;
  initialDateSort?: "asc" | "desc";
  enableAmountSort?: boolean;
  initialAmountSort?: "asc" | "desc";
}

export default function SubvencionsTable({
  subvencions,
  enableDateSort = false,
  initialDateSort = "desc",
  enableAmountSort = false,
  initialAmountSort = "desc",
}: Props) {
  const [sortField, setSortField] = useState<"date" | "amount">(
    enableDateSort ? "date" : "amount"
  );
  const [sortDir, setSortDir] = useState<"asc" | "desc">(
    enableDateSort ? initialDateSort : initialAmountSort
  );

  const visibleSubvencions = useMemo(() => {
    if (!(enableDateSort || enableAmountSort)) return subvencions;

    return [...subvencions].sort((a, b) => {
      if (sortField === "amount" && enableAmountSort) {
        const aAmount = parseFloat(a.import_concedit || "0");
        const bAmount = parseFloat(b.import_concedit || "0");
        return sortDir === "asc" ? aAmount - bAmount : bAmount - aAmount;
      }

      const aTs = a.data_concessio ? new Date(a.data_concessio).getTime() : 0;
      const bTs = b.data_concessio ? new Date(b.data_concessio).getTime() : 0;
      const aTime = Number.isNaN(aTs) ? 0 : aTs;
      const bTime = Number.isNaN(bTs) ? 0 : bTs;
      return sortDir === "asc" ? aTime - bTime : bTime - aTime;
    });
  }, [subvencions, enableDateSort, enableAmountSort, sortField, sortDir]);

  const showControls = enableDateSort || enableAmountSort;

  return (
    <>
      {showControls && (
        <div className="border-b border-gray-100 px-3 py-3 sm:px-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <div className="flex items-center gap-2">
              <label htmlFor="subvencions-sort" className="text-xs text-gray-500">
                Ordenar per
              </label>
              <select
                id="subvencions-sort"
                value={`${sortField}-${sortDir}`}
                onChange={(e) => {
                  const [field, dir] = e.target.value.split("-") as [
                    "date" | "amount",
                    "asc" | "desc",
                  ];
                  setSortField(field);
                  setSortDir(dir);
                }}
                className="rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700"
              >
                {enableDateSort && <option value="date-desc">Data (més recents)</option>}
                {enableDateSort && <option value="date-asc">Data (més antigues)</option>}
                {enableAmountSort && <option value="amount-desc">Import (més alt)</option>}
                {enableAmountSort && <option value="amount-asc">Import (més baix)</option>}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Desktop table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="min-w-[900px] w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="w-[10%] text-left py-3 px-4 font-medium text-gray-500">Data concessió</th>
              <th className="w-[28%] text-left py-3 px-4 font-medium text-gray-500">Convocatòria</th>
              <th className="w-[20%] text-left py-3 px-4 font-medium text-gray-500">Beneficiari</th>
              <th className="w-[26%] text-left py-3 px-4 font-medium text-gray-500">Departament</th>
              <th className="w-[16%] text-right py-3 px-4 font-medium text-gray-500">Import</th>
            </tr>
          </thead>
          <tbody>
            {visibleSubvencions.map((s, idx) => {
              const publicationUrl = getPublicationUrl(s.bases_reguladores);
              const rowKey = `${s.codi_concessio || ""}-${s.beneficiari_nif || ""}-${idx}`;
              return (
                <tr
                  key={rowKey}
                  className="border-b border-gray-100 hover:bg-gray-50"
                >
                  <td className="py-3 px-4 text-xs text-gray-700 whitespace-nowrap">
                    {formatDate(s.data_concessio)}
                  </td>
                  <td className="py-3 px-4 truncate" title={s.convocatoria}>
                    {publicationUrl ? (
                      <a
                        href={publicationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-gray-900 hover:underline"
                      >
                        {s.convocatoria || "—"}
                      </a>
                    ) : (
                      s.convocatoria || "—"
                    )}
                  </td>
                  <td className="py-3 px-4 truncate" title={s.beneficiari_nom}>
                    {s.beneficiari_nif && s.beneficiari_nif !== ANONYMOUS_ID ? (
                      <Link
                        href={buildBeneficiariHref(s.beneficiari_nif, s.beneficiari_nom || "")}
                        className="text-gray-900 hover:underline hover:text-indigo-600"
                      >
                        {s.beneficiari_nom || "—"}
                      </Link>
                    ) : (
                      s.beneficiari_nom || "—"
                    )}
                  </td>
                  <td className="py-3 px-4 align-top whitespace-normal break-words" title={s.departament}>
                    {s.departament || "—"}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap font-mono text-xs">
                    {s.import_concedit
                      ? formatCurrencyFull(s.import_concedit)
                      : "—"}
                  </td>
                </tr>
              );
            })}
            {visibleSubvencions.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-gray-500">
                  No s&apos;han trobat subvencions.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile card layout */}
      <div className="lg:hidden space-y-2 p-2">
        {visibleSubvencions.map((s, idx) => {
          const publicationUrl = getPublicationUrl(s.bases_reguladores);
          const rowKey = `m-${s.codi_concessio || ""}-${s.beneficiari_nif || ""}-${idx}`;
          return (
            <article
              key={rowKey}
              className="rounded-lg border border-gray-200 bg-white p-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-gray-500 mb-1">
                <span>{formatDate(s.data_concessio)}</span>
                <span className="font-mono text-gray-900 font-medium">
                  {s.import_concedit ? formatCurrencyFull(s.import_concedit) : "—"}
                </span>
              </div>

              {publicationUrl ? (
                <a
                  href={publicationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-gray-900 line-clamp-2 hover:underline"
                >
                  {s.convocatoria || "Sense convocatòria"}
                </a>
              ) : (
                <p className="text-sm font-semibold text-gray-900 line-clamp-2">
                  {s.convocatoria || "Sense convocatòria"}
                </p>
              )}

              <p className="mt-2 text-xs text-gray-700 line-clamp-1">
                <span className="text-gray-500">Beneficiari: </span>
                {s.beneficiari_nif && s.beneficiari_nif !== ANONYMOUS_ID ? (
                  <Link
                    href={buildBeneficiariHref(s.beneficiari_nif, s.beneficiari_nom || "")}
                    className="hover:underline hover:text-indigo-600"
                  >
                    {s.beneficiari_nom || "—"}
                  </Link>
                ) : (
                  s.beneficiari_nom || "—"
                )}
              </p>
              <p className="mt-1 text-xs text-gray-700">
                <span className="text-gray-500">Departament: </span>
                {s.departament || "—"}
              </p>
            </article>
          );
        })}
        {visibleSubvencions.length === 0 && (
          <div className="py-8 text-center text-sm text-gray-500">
            No s&apos;han trobat subvencions.
          </div>
        )}
      </div>
    </>
  );
}
