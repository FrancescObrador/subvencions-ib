import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  fetchBeneficiariDetail,
  fetchBeneficiariSubvencions,
  fetchBeneficiariSubvencionsCount,
  fetchBeneficiariLastGrantDate,
  fetchBeneficiariTopOrgans,
} from "@/lib/api";
import {
  formatNumber,
  formatCompactNumber,
  formatDate,
} from "@/lib/utils";
import { safeJsonLd } from "@/lib/seo/jsonld";
import {
  buildEntityBreadcrumbJsonLd,
  buildEntityJsonLdGraph,
  buildEntityMetadata,
  buildEntityPrimaryJsonLd,
} from "@/lib/seo/entity-seo";
import StatCard from "@/components/ui/StatCard";
import { YearlyTrendChartLazy } from "@/components/charts/LazyCharts";
import BeneficiariSubvencionsExplorer from "@/components/company/BeneficiariSubvencionsExplorer";
import SharePageButton from "@/components/ui/SharePageButton";
import BormeSummaryCard from "@/components/company/BormeSummaryCard";
import { loadAdminHistory } from "@/lib/borme";
import { isPersonPagesEnabled } from "@/config/constants";
import { safeDecodeURIComponent } from "@/lib/request-utils";
import { ANONYMOUS_ID, buildBeneficiariHref } from "@/lib/beneficiari-identity";

export const revalidate = 21600;

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ name?: string | string[] }>;
}

const getBeneficiariDetail = cache(async (id: string, beneficiariName?: string) =>
  fetchBeneficiariDetail(id, beneficiariName)
);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { id } = await params;
  const name = [(await searchParams).name].flat()[0];
  const decodedId = safeDecodeURIComponent(id);
  if (!decodedId || decodedId.trim().toUpperCase() === ANONYMOUS_ID) {
    return { title: "No trobat", robots: { index: false, follow: false } };
  }
  const { beneficiari } = await getBeneficiariDetail(decodedId, name);
  const totalSubvencions = parseInt(beneficiari?.num_subvencions || "0", 10);
  if (!beneficiari || totalSubvencions <= 0) {
    return { title: "Beneficiari no trobat", robots: { index: false, follow: false } };
  }
  const beneficiariName = beneficiari.beneficiari_nom || decodedId;
  const canonicalId = beneficiari.beneficiari_nif || decodedId;
  const totalAmount = parseFloat(beneficiari.total || "0");
  const description = `${formatCompactNumber(totalAmount)} concedits en ${formatNumber(
    totalSubvencions
  )} subvencions públiques a ${beneficiariName}.`;

  return buildEntityMetadata({
    title: beneficiariName,
    description,
    path: buildBeneficiariHref(canonicalId, beneficiariName),
    imagePath: "/opengraph-image",
    imageAlt: `Resum de subvencions de ${beneficiariName}`,
    keywords: [
      beneficiariName,
      decodedId,
      `${beneficiariName} subvencions`,
      "subvencions públiques Illes Balears",
    ],
    openGraphType: "article",
  });
}

export default async function BeneficiariDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const name = [(await searchParams).name].flat()[0];
  const decodedId = safeDecodeURIComponent(id);

  if (!decodedId || decodedId.trim().toUpperCase() === ANONYMOUS_ID) notFound();

  const [{ beneficiari, yearly }, subvencions, subvencionsCount, topOrgans, lastGrantDate] = await Promise.all([
    getBeneficiariDetail(decodedId, name),
    fetchBeneficiariSubvencions(decodedId, name, 0, 50),
    fetchBeneficiariSubvencionsCount(decodedId, name),
    fetchBeneficiariTopOrgans(decodedId, name, 10),
    fetchBeneficiariLastGrantDate(decodedId, name),
  ]);

  if (subvencionsCount === 0) notFound();

  const adminHistory = isPersonPagesEnabled() ? await loadAdminHistory(decodedId) : null;
  const hasBormeData = Boolean(adminHistory && adminHistory.spans.length > 0);

  const totalAmount = parseFloat(beneficiari.total);
  const numSubvencions = parseInt(beneficiari.num_subvencions, 10);
  const currentYear = new Date().getFullYear();
  const currentYearRow = yearly.find((row) => parseInt(row.year, 10) === currentYear);
  const currentYearSubvencions = currentYearRow ? parseInt(currentYearRow.num_subvencions, 10) || 0 : 0;
  const currentYearAmount = currentYearRow ? parseFloat(currentYearRow.total) || 0 : 0;
  const currentYearSubvencionsSubtitle = currentYearRow
    ? `Total històric: ${formatNumber(numSubvencions)}`
    : `Sense dades ${currentYear}. Total històric: ${formatNumber(numSubvencions)}`;
  const currentYearAmountSubtitle = currentYearRow
    ? `Total històric: ${formatCompactNumber(totalAmount)}`
    : `Sense dades ${currentYear}. Total històric: ${formatCompactNumber(totalAmount)}`;
  const entityPath = buildBeneficiariHref(beneficiari.beneficiari_nif, beneficiari.beneficiari_nom);
  const beneficiariDescription = `${formatCompactNumber(totalAmount)} concedits en ${formatNumber(numSubvencions)} subvencions públiques a ${beneficiari.beneficiari_nom}.`;
  const jsonLd = buildEntityJsonLdGraph(
    buildEntityPrimaryJsonLd({
      schemaType: "Organization",
      name: beneficiari.beneficiari_nom,
      path: entityPath,
      description: beneficiariDescription,
      extraFields: {
        identifier: beneficiari.beneficiari_nif,
      },
    }),
    buildEntityBreadcrumbJsonLd([
      { name: "Inici", path: "/" },
      { name: "Beneficiaris", path: "/beneficiaris" },
      { name: beneficiari.beneficiari_nom },
    ])
  );

  const lastGrantDateSubtitle = lastGrantDate
    ? `Darrera concessió: ${formatDate(lastGrantDate)}`
    : currentYearSubvencionsSubtitle;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      <Link
        href="/beneficiaris"
        className="text-sm text-gray-500 hover:text-gray-900 mb-4 inline-block"
      >
        &larr; Tornar a beneficiaris
      </Link>

      <div className="mb-1 flex items-start justify-between gap-3">
        <h1 className="text-3xl font-bold text-gray-900">
          {beneficiari.beneficiari_nom}
        </h1>
        <SharePageButton className="shrink-0" />
      </div>
      <p className="text-gray-500 font-mono mb-8">
        NIF: {beneficiari.beneficiari_nif}
      </p>

      <section
        className={`mb-10 ${
          hasBormeData
            ? "grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
            : "flex justify-center"
        }`}
      >
        <div className={`${hasBormeData ? "xl:col-span-7" : "w-full xl:max-w-4xl"}`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StatCard
              title={`Import concedit ${currentYear}`}
              value={formatCompactNumber(currentYearAmount)}
              subtitle={currentYearAmountSubtitle}
              compact
            />
            <StatCard
              title={`Subvencions ${currentYear}`}
              value={formatNumber(currentYearSubvencions)}
              subtitle={lastGrantDateSubtitle}
              compact
            />
          </div>

          <div className="mt-4">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Evolució anual</h2>
            <div className="bg-white rounded-lg border border-gray-100 shadow-sm p-4">
              {yearly.length > 0 ? (
                <YearlyTrendChartLazy data={yearly} />
              ) : (
                <p className="text-sm text-gray-500">No hi ha prou dades anuals per mostrar la gràfica.</p>
              )}
            </div>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-4">
          {hasBormeData && (
            <BormeSummaryCard
              spans={adminHistory?.spans || []}
              matchedName={adminHistory?.matched_name || ""}
              compact
            />
          )}
        </div>
      </section>

      {/* Departaments concedents */}
      {topOrgans.length > 0 && (
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Departaments concedents</h2>
          <div className="bg-white rounded-lg border border-gray-100 shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="text-left py-3 px-4 font-medium text-gray-500">Departament</th>
                  <th className="w-36 text-right py-3 px-4 font-medium text-gray-500">Import concedit</th>
                  <th className="w-28 text-right py-3 px-4 font-medium text-gray-500">Subvencions</th>
                </tr>
              </thead>
              <tbody>
                {topOrgans.map((organ, idx) => (
                  <tr key={`${organ.departament}-${idx}`} className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50">
                    <td className="py-3 px-4 break-words">
                      <Link
                        href={`/organismes/${encodeURIComponent(organ.departament)}`}
                        className="text-gray-900 hover:underline hover:text-indigo-600"
                      >
                        {organ.departament}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-right font-medium">
                      {formatCompactNumber(parseFloat(organ.total || "0"))}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {formatNumber(parseInt(organ.num_subvencions || "0", 10))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Full subvencions with pagination */}
      <section>
        <BeneficiariSubvencionsExplorer
          nif={beneficiari.beneficiari_nif}
          beneficiariNom={beneficiari.beneficiari_nom}
          initialSubvencions={subvencions}
          totalSubvencions={subvencionsCount}
        />
      </section>
    </div>
  );
}
