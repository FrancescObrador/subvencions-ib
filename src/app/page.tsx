import type { Metadata } from "next";
import Link from "next/link";
import {
  fetchTotalSubvencions,
  fetchTotalAmount,
  fetchUniqueBeneficiaris,
  fetchTopBeneficiaris,
  fetchYearlyTrend,
  fetchSubvencions,
  fetchTopOrgans,
} from "@/lib/api";
import {
  formatCompactNumber,
  formatCurrencyFull,
  formatDate,
  formatNumber,
  getPublicationUrl,
} from "@/lib/utils";
import StatCard from "@/components/ui/StatCard";
import {
  CompanyBarChartLazy,
  YearlyTrendChartLazy,
} from "@/components/charts/LazyCharts";
import { safeJsonLd } from "@/lib/seo/jsonld";
import { SITE_NAME, SITE_URL, DATA_DISCLAIMER } from "@/config/constants";
import { ANONYMOUS_ID, buildBeneficiariHref } from "@/lib/beneficiari-identity";

export const metadata: Metadata = {
  title: "Subvencions públiques a les Illes Balears | subvencions.ib",
  description:
    "Consulta subvencions i ajuts públics del Govern de les Illes Balears per beneficiari, organisme i convocatòria.",
  keywords: [
    "subvencions públiques Illes Balears",
    "ajuts públics Illes Balears",
    "subvencions CAIB",
    "beneficiaris subvencions Illes Balears",
    "convocatòries subvencions Illes Balears",
    "departaments concedents Illes Balears",
    "dades obertes subvencions CAIB",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Subvencions públiques a les Illes Balears",
    description:
      "Consulta subvencions i ajuts públics del Govern de les Illes Balears per beneficiari, organisme i convocatòria.",
    url: SITE_URL,
    siteName: SITE_NAME,
    type: "website",
    images: [
      {
        url: "/social-card-v1.png",
        width: 1200,
        height: 630,
        alt: "Subvencions públiques a les Illes Balears - subvencions.ib",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Subvencions públiques a les Illes Balears",
    description:
      "Consulta subvencions i ajuts públics del Govern de les Illes Balears per beneficiari, organisme i convocatòria.",
    images: ["/social-card-v1.png"],
  },
};

export default async function HomePage() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const topBeneficiarisMinYear = currentYear - 2;

  const [
    totalSubvencions,
    totalAmount,
    uniqueBeneficiaris,
    topBeneficiaris,
    yearlyTrend,
    recentSubvencions,
    topOrgans,
  ] = await Promise.all([
    fetchTotalSubvencions(),
    fetchTotalAmount(),
    fetchUniqueBeneficiaris(),
    fetchTopBeneficiaris(10, { minYear: topBeneficiarisMinYear, maxYear: currentYear }),
    fetchYearlyTrend(),
    fetchSubvencions({ page: 1, pageSize: 8 }),
    fetchTopOrgans(10, { minYear: currentYear - 2, maxYear: currentYear }),
  ]);

  const currentYearRow = yearlyTrend.find((row) => parseInt(row.year, 10) === currentYear);
  const currentYearSubvencions = currentYearRow ? parseInt(currentYearRow.num_subvencions, 10) || 0 : 0;
  const currentYearAmount = currentYearRow ? parseFloat(currentYearRow.total) || 0 : 0;

  // YoY trend: compare last two complete years (currentYear-1 vs currentYear-2)
  const previousYearRow = yearlyTrend.find((row) => parseInt(row.year, 10) === currentYear - 1);
  const twoYearsAgoRow = yearlyTrend.find((row) => parseInt(row.year, 10) === currentYear - 2);
  const prevSubvencions = previousYearRow ? parseInt(previousYearRow.num_subvencions, 10) || 0 : 0;
  const twoYearsSubvencions = twoYearsAgoRow ? parseInt(twoYearsAgoRow.num_subvencions, 10) || 0 : 0;
  const subvencionsTrend =
    twoYearsSubvencions > 0 ? ((prevSubvencions - twoYearsSubvencions) / twoYearsSubvencions) * 100 : null;
  const prevAmount = previousYearRow ? parseFloat(previousYearRow.total) || 0 : 0;
  const twoYearsAmount = twoYearsAgoRow ? parseFloat(twoYearsAgoRow.total) || 0 : 0;
  const amountTrend =
    twoYearsAmount > 0 ? ((prevAmount - twoYearsAmount) / twoYearsAmount) * 100 : null;
  const trendLabel =
    previousYearRow && twoYearsAgoRow
      ? `${twoYearsAgoRow.year}→${previousYearRow.year}`
      : undefined;

  // Map BeneficiariAggregation to CompanyAggregation shape for CompanyBarChartLazy
  const topBeneficiarisChartData = topBeneficiaris.map((b) => ({
    identificacio_adjudicatari: b.beneficiari_nif,
    denominacio_adjudicatari: b.beneficiari_nom,
    total: b.total,
    num_contracts: b.num_subvencions,
  }));

  const homeJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: SITE_NAME,
        url: SITE_URL,
        inLanguage: "ca",
        description:
          "Subvencions públiques a les Illes Balears: cercador i anàlisi d'ajuts per entitats beneficiàries i organismes amb dades obertes.",
      },
      {
        "@type": "DataCatalog",
        name: "Observatori de subvencions públiques a les Illes Balears",
        url: SITE_URL,
        inLanguage: "ca",
        about: "Subvencions públiques a les Illes Balears",
      },
    ],
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(homeJsonLd) }} />
      <section className="mb-10 bg-gradient-to-b from-indigo-50/60 to-white">
        <div className="mx-auto max-w-7xl px-4 pb-4 pt-10">
          <div className="mb-2 flex justify-center">
            <span className="hidden items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-medium text-indigo-700 shadow-sm sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500"></span>
              {formatNumber(totalSubvencions)} subvencions · {formatCompactNumber(totalAmount)} concedits · Dades obertes
            </span>
          </div>
          <div className="relative mb-3 mt-2">
            <h1 className="text-3xl font-bold text-gray-900 text-center leading-tight sm:text-4xl">
              Subvencions públiques a les Illes Balears
            </h1>
          </div>
          <p className="mb-5 text-center text-sm text-gray-600 sm:text-base max-w-2xl mx-auto">
            Observatori independent per consultar qui rep subvencions i ajuts públics a les Illes Balears. Cerca per <span className="font-medium text-gray-900">beneficiari</span>, <span className="font-medium text-gray-900">organisme</span> o <span className="font-medium text-gray-900">convocatòria</span>.
          </p>
          <div className="mb-2 hidden flex-wrap items-center justify-center gap-4 text-xs text-gray-500 sm:flex">
            <Link href="/beneficiaris" className="underline hover:text-gray-800">Rànquing beneficiaris</Link>
            <Link href="/organismes" className="underline hover:text-gray-800">Rànquing organismes</Link>
            <Link href="/subvencions" className="underline hover:text-gray-800">Explorador subvencions</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-8">
        {/* Data disclaimer */}
        <div className="mb-6 rounded-lg border border-blue-100 bg-blue-50 p-3">
          <div className="flex items-start gap-2">
            <svg className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
            </svg>
            <p className="text-xs text-blue-800">{DATA_DISCLAIMER}</p>
          </div>
        </div>

        <section className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title={`Subvencions ${currentYear} (en curs)`}
            value={formatNumber(currentYearSubvencions)}
            trend={subvencionsTrend}
            trendLabel={trendLabel}
            subtitle={`Any complet ${currentYear - 1}: ${formatNumber(prevSubvencions)}`}
          />
          <StatCard
            title={`Import concedit ${currentYear} (en curs)`}
            value={formatCompactNumber(currentYearAmount)}
            trend={amountTrend}
            trendLabel={trendLabel}
            subtitle={`Any complet ${currentYear - 1}: ${formatCompactNumber(prevAmount)}`}
          />
          <StatCard
            title="Entitats beneficiàries"
            value={formatNumber(uniqueBeneficiaris)}
            subtitle="Sense comptar persones físiques (anonimitzades)"
          />
          <StatCard
            title="Total subvencions al dataset"
            value={formatNumber(totalSubvencions)}
            subtitle="Publicades al portal de dades obertes CAIB"
          />
        </section>

        <section className="mb-10 grid grid-cols-1 gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">
                Top 10 beneficiaris per import concedit {topBeneficiarisMinYear}-{currentYear}
              </h2>
              <Link href="/beneficiaris" className="text-sm text-gray-600 underline hover:text-gray-900">
                Veure tots
              </Link>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
              <CompanyBarChartLazy data={topBeneficiarisChartData} />
            </div>
            <p className="mt-2 text-xs text-gray-500">Basat en la data de concessió de la subvenció.</p>
          </div>

          <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold text-gray-900">Departaments concedents {currentYear - 2}-{currentYear}</h2>
            <div className="overflow-hidden rounded-md border border-gray-100">
              <table className="w-full text-sm">
                <tbody>
                  {topOrgans.map((organ, index) => (
                    <tr key={`${organ.departament}-${index}`} className="border-b border-gray-100 last:border-b-0">
                      <td className="px-2 py-2 text-xs text-gray-500">{index + 1}</td>
                      <td className="px-1 py-2">
                        <Link
                          href={`/organismes/${encodeURIComponent(organ.departament)}`}
                          className="text-gray-700 hover:text-indigo-600 hover:underline"
                        >
                          {organ.departament}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right font-medium text-gray-900 whitespace-nowrap">
                        {formatCompactNumber(parseFloat(organ.total) || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-gray-500">Inclou Govern Balear, consells insulars, consorcis i ens públics.</p>
          </div>
        </section>

        <section className="mb-10">
          <div>
            <h2 className="mb-4 text-2xl font-bold text-gray-900">Evolució anual</h2>
            <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
              <YearlyTrendChartLazy data={yearlyTrend} />
            </div>
            <p className="mt-2 text-xs text-gray-400">
              Les dades dels darrers anys disponibles al portal de dades obertes de la CAIB.
            </p>
          </div>
        </section>

        <section className="mb-10">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-2xl font-bold text-gray-900">Subvencions recents</h2>
            <Link href="/subvencions" className="text-sm text-gray-600 underline hover:text-gray-900">
              Veure explorer complet
            </Link>
          </div>
          <div className="space-y-3 md:hidden">
            {recentSubvencions.map((s, index) => {
              const publicationUrl = getPublicationUrl(s.bases_reguladores);
              return (
                <article
                  key={`${s.codi_concessio}-${index}`}
                  className="rounded-lg border border-gray-100 bg-white p-3 shadow-sm"
                >
                  <p className="mb-1 text-xs text-gray-500">{formatDate(s.data_concessio)}</p>
                  {publicationUrl ? (
                    <a
                      href={publicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="line-clamp-2 text-sm font-medium text-gray-900 hover:underline"
                    >
                      {s.convocatoria || "—"}
                    </a>
                  ) : (
                    <p className="line-clamp-2 text-sm font-medium text-gray-900">{s.convocatoria || "—"}</p>
                  )}
                  <p className="mt-1 line-clamp-2 text-xs text-gray-600">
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
                  <p className="mt-1 line-clamp-2 text-xs text-gray-600">{s.departament || "—"}</p>
                  <div className="mt-2 flex items-center justify-end">
                    <span className="font-mono text-xs text-gray-900">
                      {formatCurrencyFull(s.import_concedit || "0")}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="hidden overflow-x-auto rounded-lg border border-gray-100 bg-white shadow-sm md:block">
            <table className="min-w-[860px] w-full table-fixed text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="w-[12%] px-4 py-3 text-left font-medium text-gray-500">Data</th>
                  <th className="w-[26%] px-4 py-3 text-left font-medium text-gray-500">Convocatòria</th>
                  <th className="w-[20%] px-4 py-3 text-left font-medium text-gray-500">Beneficiari</th>
                  <th className="w-[26%] px-4 py-3 text-left font-medium text-gray-500">Departament</th>
                  <th className="w-[16%] px-4 py-3 text-right font-medium text-gray-500">Import</th>
                </tr>
              </thead>
              <tbody>
                {recentSubvencions.map((s, index) => {
                  const publicationUrl = getPublicationUrl(s.bases_reguladores);
                  return (
                    <tr key={`${s.codi_concessio}-${index}`} className="border-b border-gray-100 align-top hover:bg-gray-50">
                      <td className="px-4 py-3 text-xs text-gray-700">{formatDate(s.data_concessio)}</td>
                      <td className="px-4 py-3 text-gray-900" title={s.convocatoria || ""}>
                        {publicationUrl ? (
                          <a
                            href={publicationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline"
                          >
                            {s.convocatoria || "—"}
                          </a>
                        ) : (
                          s.convocatoria || "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-700" title={s.beneficiari_nom || ""}>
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
                      </td>
                      <td className="px-4 py-3 text-gray-700" title={s.departament || ""}>{s.departament || "—"}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-gray-900">
                        {formatCurrencyFull(s.import_concedit || "0")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Mostra de les subvencions més recents per data de concessió.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Link
            href="/beneficiaris"
            className="group rounded-lg border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-indigo-200 hover:shadow-md"
          >
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
              </svg>
            </div>
            <h3 className="mb-1 font-semibold text-gray-900">Beneficiaris</h3>
            <p className="text-sm text-gray-600">
              Rànquing per import total concedit. Cerca per nom o NIF i veu l&apos;historial complet.
            </p>
          </Link>
          <Link
            href="/organismes"
            className="group rounded-lg border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-purple-200 hover:shadow-md"
          >
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-purple-50 text-purple-600 transition-colors group-hover:bg-purple-100">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 9l9-6 9 6m-1.5 12V10.332A48.36 48.36 0 0 0 12 10c-2.551 0-5.056.2-7.5.582V21M3 21h18M12 6.75h.008v.008H12V6.75Z" />
              </svg>
            </div>
            <h3 className="mb-1 font-semibold text-gray-900">Organismes</h3>
            <p className="text-sm text-gray-600">
              Conselleries, departaments i ens públics del Govern Balear. Detall anual i beneficiaris principals.
            </p>
          </Link>
          <Link
            href="/subvencions"
            className="group rounded-lg border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-teal-200 hover:shadow-md"
          >
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-600 transition-colors group-hover:bg-teal-100">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
              </svg>
            </div>
            <h3 className="mb-1 font-semibold text-gray-900">Subvencions</h3>
            <p className="text-sm text-gray-600">
              Explora totes les subvencions amb filtres per any, departament, instrument i import.
            </p>
          </Link>
        </section>
      </div>
    </div>
  );
}
