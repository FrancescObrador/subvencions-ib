import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import {
  fetchOrganDetail,
  fetchOrganRecentSubvencions,
  fetchOrganTopBeneficiaris,
} from "@/lib/api";
import {
  formatCurrency,
  formatNumber,
  formatCompactNumber,
  formatDate,
  getPublicationUrl,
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
import SharePageButton from "@/components/ui/SharePageButton";
import OrganSubvencionsExplorer from "@/components/organ/OrganSubvencionsExplorer";
import { ANONYMOUS_ID, buildBeneficiariHref } from "@/lib/beneficiari-identity";

export const revalidate = 21600;

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const getOrganDetail = cache(async (id: string) => fetchOrganDetail(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const { organ } = await getOrganDetail(decodedId);
  const organName = organ?.departament || decodedId;
  const canonicalOrganId = organ?.departament || decodedId;
  const totalAmount = parseFloat(organ?.total || "0");
  const totalSubvencions = parseInt(organ?.num_subvencions || "0", 10);
  const description = organ
    ? `${formatCompactNumber(totalAmount)} concedits en ${formatNumber(totalSubvencions)} subvencions públiques per ${organName}.`
    : `Detall de les subvencions públiques de ${organName}.`;

  const entityPath = `/organismes/${encodeURIComponent(canonicalOrganId)}`;
  return buildEntityMetadata({
    title: organName,
    description,
    path: entityPath,
    imagePath: `${entityPath}/opengraph-image`,
    imageAlt: `Resum de subvencions de ${organName}`,
    keywords: [
      organName,
      `${organName} subvencions`,
      "departament concedent",
      "subvencions públiques Illes Balears",
    ],
    openGraphType: "article",
  });
}

export default async function OrganDetailPage({ params }: Props) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);

  const [{ organ, yearly }, recentSubvencions, topBeneficiaris] = await Promise.all([
    getOrganDetail(decodedId),
    fetchOrganRecentSubvencions(decodedId, 10),
    fetchOrganTopBeneficiaris(decodedId, 10),
  ]);

  if (!organ) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <p className="text-gray-500">No s&apos;ha trobat l&apos;organisme.</p>
        <Link href="/organismes" className="text-blue-600 hover:underline mt-4 inline-block">
          Tornar a organismes
        </Link>
      </div>
    );
  }

  const totalAmount = parseFloat(organ.total);
  const numSubvencions = parseInt(organ.num_subvencions, 10);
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

  const lastGrantDate = recentSubvencions[0]?.data_concessio;
  const entityPath = `/organismes/${encodeURIComponent(organ.departament)}`;
  const organDescription = `${formatCompactNumber(totalAmount)} concedits en ${formatNumber(numSubvencions)} subvencions públiques per ${organ.departament}.`;
  const hasTopBeneficiaris = topBeneficiaris.length > 0;

  const jsonLd = buildEntityJsonLdGraph(
    buildEntityPrimaryJsonLd({
      schemaType: "GovernmentOrganization",
      name: organ.departament,
      path: entityPath,
      description: organDescription,
    }),
    buildEntityBreadcrumbJsonLd([
      { name: "Inici", path: "/" },
      { name: "Organismes", path: "/organismes" },
      { name: organ.departament },
    ])
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      <Link href="/organismes" className="text-sm text-gray-500 hover:text-gray-900 mb-4 inline-block">
        &larr; Tornar a organismes
      </Link>

      <div className="mb-1 flex items-start justify-between gap-3">
        <h1 className="text-3xl font-bold text-gray-900">{organ.departament}</h1>
        <SharePageButton className="shrink-0" />
      </div>
      <p className="text-gray-500 mb-8">Departament concedent</p>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-12">
        <StatCard
          title={`Import concedit ${currentYear}`}
          value={formatCompactNumber(currentYearAmount)}
          subtitle={currentYearAmountSubtitle}
        />
        <StatCard
          title={`Subvencions ${currentYear}`}
          value={formatNumber(currentYearSubvencions)}
          subtitle={currentYearSubvencionsSubtitle}
        />
      </section>

      <section className="mb-12">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Evolució anual</h2>
            <div className="bg-white rounded-lg border border-gray-100 shadow-sm p-4">
              {yearly.length > 0 ? (
                <YearlyTrendChartLazy data={yearly} />
              ) : (
                <p className="text-sm text-gray-500">No hi ha prou dades anuals per mostrar la gràfica.</p>
              )}
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Subvencions recents</h2>
            <div className="bg-white rounded-lg border border-gray-100 shadow-sm overflow-hidden">
              <div className="border-b border-gray-100 px-4 py-3 text-xs text-gray-500">
                Darrera concessió: <span className="font-medium text-gray-700">{formatDate(lastGrantDate)}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[520px] w-full table-auto text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50">
                      <th className="w-[50%] text-left py-2.5 px-3 md:px-4 font-medium text-gray-500">Beneficiari</th>
                      <th className="w-[20%] text-left py-2.5 px-3 md:px-4 font-medium text-gray-500 whitespace-nowrap">Data</th>
                      <th className="w-[30%] text-right py-2.5 px-3 md:px-4 font-medium text-gray-500 whitespace-nowrap">Import</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentSubvencions.map((s, idx) => {
                      const publicationUrl = getPublicationUrl(s.bases_reguladores);
                      return (
                        <tr key={`${s.codi_concessio}-mini-${idx}`} className="border-b border-gray-100 last:border-b-0">
                          <td className="py-2.5 px-3 md:px-4 align-top text-gray-700">
                            {publicationUrl ? (
                              <a
                                href={publicationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={s.beneficiari_nom || ""}
                                className="block line-clamp-2 break-words leading-6 hover:underline"
                              >
                                {s.beneficiari_nom && s.beneficiari_nif !== ANONYMOUS_ID ? (
                                  <Link
                                    href={buildBeneficiariHref(s.beneficiari_nif || "", s.beneficiari_nom)}
                                    className="hover:underline hover:text-indigo-600"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {s.beneficiari_nom}
                                  </Link>
                                ) : s.beneficiari_nom || "—"}
                              </a>
                            ) : (
                              <span
                                title={s.beneficiari_nom || ""}
                                className="block line-clamp-2 break-words leading-6"
                              >
                                {s.beneficiari_nom && s.beneficiari_nif !== ANONYMOUS_ID ? (
                                  <Link
                                    href={buildBeneficiariHref(s.beneficiari_nif || "", s.beneficiari_nom)}
                                    className="hover:underline hover:text-indigo-600"
                                  >
                                    {s.beneficiari_nom}
                                  </Link>
                                ) : s.beneficiari_nom || "—"}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 md:px-4 align-top whitespace-nowrap text-gray-700">{formatDate(s.data_concessio)}</td>
                          <td className="py-2.5 px-3 md:px-4 align-top text-right whitespace-nowrap text-gray-900 tabular-nums">
                            {s.import_concedit ? formatCurrency(s.import_concedit) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {hasTopBeneficiaris && (
        <section className="mb-12">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Beneficiaris principals</h2>
            <div className="bg-white rounded-lg border border-gray-100 shadow-sm overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th className="text-left py-3 px-4 font-medium text-gray-500">Beneficiari</th>
                    <th className="w-36 text-right py-3 px-4 font-medium text-gray-500">Import concedit</th>
                    <th className="w-28 text-right py-3 px-4 font-medium text-gray-500">Subvencions</th>
                    <th className="w-28 text-right py-3 px-4 font-medium text-gray-500">% total</th>
                  </tr>
                </thead>
                <tbody>
                  {topBeneficiaris.map((b, idx) => {
                    const bAmount = parseFloat(b.total || "0");
                    const pct = totalAmount > 0 ? (bAmount / totalAmount) * 100 : 0;
                    return (
                      <tr key={`${b.beneficiari_nif}-${idx}`} className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50">
                        <td className="py-3 px-4 break-words">
                          <Link
                            href={buildBeneficiariHref(b.beneficiari_nif, b.beneficiari_nom)}
                            className="text-gray-900 hover:underline hover:text-indigo-600"
                          >
                            {b.beneficiari_nom}
                          </Link>
                          <p className="text-xs text-gray-500 font-mono mt-0.5">{b.beneficiari_nif}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-medium">
                          {formatCurrency(bAmount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {formatNumber(parseInt(b.num_subvencions || "0", 10))}
                        </td>
                        <td className="py-3 px-4 text-right text-gray-600">
                          {pct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section>
        <OrganSubvencionsExplorer organName={organ.departament} />
      </section>
    </div>
  );
}
