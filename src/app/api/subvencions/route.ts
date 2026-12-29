import { NextRequest, NextResponse } from "next/server";
import { fetchSubvencions, fetchSubvencionsCount } from "@/lib/api";
import {
  API_ROUTE_S_MAXAGE_SECONDS,
  API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS,
} from "@/config/constants";
import {
  csvEscape,
  parseSafePage,
  pickFromRecord,
  sanitizeSearchParam,
} from "@/lib/request-utils";

function toSubvencionsCsv(
  rows: Awaited<ReturnType<typeof fetchSubvencions>>
): string {
  const header = [
    "codi_concessio",
    "departament",
    "convocatoria",
    "beneficiari_nif",
    "beneficiari_nom",
    "import_concedit",
    "instrument",
    "data_concessio",
  ];

  const lines = rows.map((r) =>
    [
      r.codi_concessio,
      r.departament,
      r.convocatoria,
      r.beneficiari_nif,
      r.beneficiari_nom,
      r.import_concedit,
      r.instrument,
      r.data_concessio,
    ]
      .map(csvEscape)
      .join(",")
  );

  return [header.join(","), ...lines].join("\n");
}

const SORT_MAP: Record<string, { orderBy: string; orderDir: "ASC" | "DESC" }> =
  {
    "date-desc": { orderBy: "date", orderDir: "DESC" },
    "date-asc": { orderBy: "date", orderDir: "ASC" },
    "amount-desc": { orderBy: "import_concedit", orderDir: "DESC" },
    "amount-asc": { orderBy: "import_concedit", orderDir: "ASC" },
  };

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const format = searchParams.get("format");
  const sortKey = searchParams.get("sort") || undefined;
  const sortOpts = pickFromRecord(SORT_MAP, sortKey);
  const page = parseSafePage(searchParams.get("page"));

  const filters = {
    year: sanitizeSearchParam(searchParams.get("year"), 4) || undefined,
    departament: sanitizeSearchParam(searchParams.get("departament"), 160) || undefined,
    instrument: sanitizeSearchParam(searchParams.get("instrument"), 120) || undefined,
    amountMin: sanitizeSearchParam(searchParams.get("amountMin"), 20) || undefined,
    amountMax: sanitizeSearchParam(searchParams.get("amountMax"), 20) || undefined,
    nif: sanitizeSearchParam(searchParams.get("nif"), 80) || undefined,
    beneficiari_nom: sanitizeSearchParam(searchParams.get("beneficiari_nom"), 160) || undefined,
    convocatoria: sanitizeSearchParam(searchParams.get("convocatoria"), 160) || undefined,
    search: sanitizeSearchParam(searchParams.get("search")) || undefined,
    page,
    ...(sortOpts && { orderBy: sortOpts.orderBy, orderDir: sortOpts.orderDir }),
  };

  if (format === "csv") {
    const data = await fetchSubvencions(filters);
    const csv = toSubvencionsCsv(data);
    const timestamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="subvencions-${timestamp}.csv"`,
        "Cache-Control": `public, s-maxage=${API_ROUTE_S_MAXAGE_SECONDS}, stale-while-revalidate=${API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS}`,
      },
    });
  }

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
