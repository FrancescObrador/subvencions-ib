import { NextRequest, NextResponse } from "next/server";
import { fetchSubvencions, fetchSubvencionsCount } from "@/lib/api";
import {
  API_ROUTE_S_MAXAGE_SECONDS,
  API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS,
} from "@/config/constants";

interface Props {
  params: Promise<{ nif: string }>;
}

const SORT_MAP: Record<string, { orderBy: string; orderDir: "ASC" | "DESC" }> = {
  "date-desc": { orderBy: "date", orderDir: "DESC" },
  "date-asc": { orderBy: "date", orderDir: "ASC" },
  "amount-desc": { orderBy: "import_concedit", orderDir: "DESC" },
  "amount-asc": { orderBy: "import_concedit", orderDir: "ASC" },
};

export async function GET(request: NextRequest, { params }: Props) {
  const { nif } = await params;
  const decodedNif = decodeURIComponent(nif);

  const { searchParams } = request.nextUrl;
  const sortKey = searchParams.get("sort") || undefined;
  const sortOpts = sortKey ? SORT_MAP[sortKey] : undefined;
  const parsedPage = parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const filters = {
    nif: decodedNif,
    departament: searchParams.get("departament") || undefined,
    beneficiari_nom: searchParams.get("beneficiari_nom") || undefined,
    page,
    ...(sortOpts && { orderBy: sortOpts.orderBy, orderDir: sortOpts.orderDir }),
  };

  const [data, total] = await Promise.all([
    fetchSubvencions(filters),
    fetchSubvencionsCount(filters),
  ]);

  return NextResponse.json(
    { data, total },
    {
      headers: {
        "Cache-Control": `public, s-maxage=${API_ROUTE_S_MAXAGE_SECONDS}, stale-while-revalidate=${API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS}`,
      },
    }
  );
}
