import type { Metadata } from "next";
import { fetchBeneficiaris, fetchBeneficiarisCount } from "@/lib/api";
import BeneficiarisTable from "@/components/tables/BeneficiarisTable";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import { parseSafePage, sanitizeSearchParam } from "@/lib/request-utils";
import SharePageButton from "@/components/ui/SharePageButton";

export const metadata: Metadata = {
  title: "Beneficiaris de subvencions",
  description:
    "Rànquing de beneficiaris per import total de subvencions i ajuts rebuts de les administracions de les Illes Balears.",
};

interface Props {
  searchParams: Promise<{ search?: string | string[]; page?: string | string[] }>;
}

export default async function BeneficiarisPage({ searchParams }: Props) {
  const params = await searchParams;
  const search = sanitizeSearchParam(params.search);
  const page = parseSafePage(params.page);
  const offset = (page - 1) * DEFAULT_PAGE_SIZE;

  const [beneficiaris, total] = await Promise.all([
    fetchBeneficiaris(offset, DEFAULT_PAGE_SIZE, search || undefined),
    fetchBeneficiarisCount(search || undefined),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h1 className="text-3xl font-bold text-gray-900">
          Beneficiaris de subvencions
        </h1>
        <SharePageButton className="shrink-0" />
      </div>
      <p className="text-gray-600 mb-8">
        Rànquing de beneficiaris per import total de subvencions i ajuts rebuts de les administracions de les Illes Balears.
        Pots filtrar per nom de beneficiari o NIF per veure qui concentra més ajuts.
      </p>

      <BeneficiarisTable
        initialData={beneficiaris}
        initialTotal={total}
        initialSearch={search}
        initialPage={page}
      />
    </div>
  );
}
