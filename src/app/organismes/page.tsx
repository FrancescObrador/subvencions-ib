import type { Metadata } from "next";
import { fetchOrgans, fetchOrgansCount } from "@/lib/api";
import OrgansTable from "@/components/tables/OrgansTable";
import { DEFAULT_PAGE_SIZE } from "@/config/constants";
import { parseSafePage, sanitizeSearchParam } from "@/lib/request-utils";
import SharePageButton from "@/components/ui/SharePageButton";

export const metadata: Metadata = {
  title: "Departaments concedents",
  description:
    "Rànquing de departaments i organismes per import total de subvencions concedides a les Illes Balears.",
};

interface Props {
  searchParams: Promise<{ search?: string | string[]; page?: string | string[] }>;
}

export default async function OrganismesPage({ searchParams }: Props) {
  const params = await searchParams;
  const search = sanitizeSearchParam(params.search);
  const page = parseSafePage(params.page);
  const offset = (page - 1) * DEFAULT_PAGE_SIZE;

  const [organs, total] = await Promise.all([
    fetchOrgans(offset, DEFAULT_PAGE_SIZE, search || undefined),
    fetchOrgansCount(search || undefined),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h1 className="text-3xl font-bold text-gray-900">Departaments concedents</h1>
        <SharePageButton className="shrink-0" />
      </div>
      <p className="text-gray-600 mb-8">
        Rànquing de departaments per import total concedit. Fes clic en un departament per veure
        l&apos;evolució anual, les entitats beneficiàries i les subvencions recents.
      </p>

      <OrgansTable
        initialData={organs}
        initialTotal={total}
        initialSearch={search}
        initialPage={page}
      />
    </div>
  );
}
