import type { Metadata } from "next";
import SubvencioExplorer from "./SubvencioExplorer";
import SharePageButton from "@/components/ui/SharePageButton";
import { fetchSubvencions, fetchSubvencionsCount } from "@/lib/api";

export const metadata: Metadata = {
  title: "Explorador de subvencions",
  description:
    "Explora totes les subvencions públiques a les Illes Balears amb filtres per any, departament, instrument i import.",
};

interface Props {
  searchParams: Promise<{
    year?: string;
    departament?: string;
    instrument?: string;
    amountMin?: string;
    amountMax?: string;
    search?: string;
    page?: string;
  }>;
}

export default async function SubvencionsPage({ searchParams }: Props) {
  const params = await searchParams;
  const initialFilters = {
    year: params.year || "",
    departament: params.departament || "",
    instrument: params.instrument || "",
    amountMin: params.amountMin || "",
    amountMax: params.amountMax || "",
    search: params.search || "",
  };
  const initialPage = Math.max(1, parseInt(params.page || "1", 10) || 1);
  const queryFilters = {
    year: initialFilters.year || undefined,
    departament: initialFilters.departament || undefined,
    instrument: initialFilters.instrument || undefined,
    amountMin: initialFilters.amountMin || undefined,
    amountMax: initialFilters.amountMax || undefined,
    search: initialFilters.search || undefined,
  };

  const [initialSubvencions, initialTotal] = await Promise.all([
    fetchSubvencions({ ...queryFilters, page: initialPage }),
    fetchSubvencionsCount(queryFilters),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h1 className="text-3xl font-bold text-gray-900">
          Explorador de subvencions
        </h1>
        <SharePageButton className="shrink-0" />
      </div>
      <p className="text-gray-600 mb-8">
        Cerca i filtra totes les subvencions públiques publicades al portal de dades obertes de les Illes Balears.
      </p>
      <SubvencioExplorer
        initialFilters={initialFilters}
        initialPage={initialPage}
        initialSubvencions={initialSubvencions}
        initialTotal={initialTotal}
      />
    </div>
  );
}
