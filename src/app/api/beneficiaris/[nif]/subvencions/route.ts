import { NextRequest, NextResponse } from "next/server";
import { fetchSubvencions, fetchSubvencionsCount } from "@/lib/api";
import { ANONYMOUS_ID } from "@/lib/beneficiari-identity";
import {
  API_ROUTE_S_MAXAGE_SECONDS,
  API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS,
} from "@/config/constants";
import {
  parseSafePage,
  pickFromRecord,
  safeDecodeURIComponent,
  sanitizeSearchParam,
} from "@/lib/request-utils";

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
  const decodedNif = safeDecodeURIComponent(nif);
  if (!decodedNif) {
    return NextResponse.json(
      { error: "Paràmetre invàlid" },
      { status: 400, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" } }
    );
  }
  if (decodedNif.trim().toUpperCase() === ANONYMOUS_ID) {
    return NextResponse.json(
      { data: [], total: 0 },
      { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" } }
    );
  }

  const { searchParams } = request.nextUrl;
  const sortKey = searchParams.get("sort") || undefined;
  const sortOpts = pickFromRecord(SORT_MAP, sortKey);
  const page = parseSafePage(searchParams.get("page"));

  const filters = {
    nif: decodedNif,
    departament: sanitizeSearchParam(searchParams.get("departament"), 160) || undefined,
    beneficiari_nom: sanitizeSearchParam(searchParams.get("beneficiari_nom"), 160) || undefined,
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
