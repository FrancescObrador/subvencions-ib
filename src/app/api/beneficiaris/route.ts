import { NextRequest, NextResponse } from "next/server";
import { fetchBeneficiaris, fetchBeneficiarisCount } from "@/lib/api";
import {
  DEFAULT_PAGE_SIZE,
  API_ROUTE_S_MAXAGE_SECONDS,
  API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS,
} from "@/config/constants";
import {
  csvEscape,
  parseSafePage,
  sanitizeSearchParam,
} from "@/lib/request-utils";

function toBeneficiarisCsv(
  rows: Awaited<ReturnType<typeof fetchBeneficiaris>>
): string {
  const header = [
    "beneficiari_nif",
    "beneficiari_nom",
    "total",
    "num_subvencions",
  ];
  const lines = rows.map((r) =>
    [r.beneficiari_nif, r.beneficiari_nom, r.total, r.num_subvencions]
      .map(csvEscape)
      .join(",")
  );
  return [header.join(","), ...lines].join("\n");
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const format = searchParams.get("format");
  const rawSearch = sanitizeSearchParam(searchParams.get("search"));
  const search = rawSearch.length >= 2 ? rawSearch : "";
  const includeTotal = searchParams.get("includeTotal") !== "0";
  const page = parseSafePage(searchParams.get("page"));
  const offset = (page - 1) * DEFAULT_PAGE_SIZE;

  if (format === "csv") {
    const data = await fetchBeneficiaris(
      offset,
      DEFAULT_PAGE_SIZE,
      search || undefined
    );
    const csv = toBeneficiarisCsv(data);
    const timestamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="beneficiaris-${timestamp}.csv"`,
        "Cache-Control": `public, s-maxage=${API_ROUTE_S_MAXAGE_SECONDS}, stale-while-revalidate=${API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS}`,
      },
    });
  }

  const data = await fetchBeneficiaris(
    offset,
    DEFAULT_PAGE_SIZE,
    search || undefined
  );

  if (!includeTotal) {
    return NextResponse.json(
      { data },
      {
        headers: {
          "Cache-Control": `public, s-maxage=${API_ROUTE_S_MAXAGE_SECONDS}, stale-while-revalidate=${API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS}`,
        },
      }
    );
  }

  const total = await fetchBeneficiarisCount(search || undefined);

  return NextResponse.json(
    { data, total },
    {
      headers: {
        "Cache-Control": `public, s-maxage=${API_ROUTE_S_MAXAGE_SECONDS}, stale-while-revalidate=${API_ROUTE_STALE_WHILE_REVALIDATE_SECONDS}`,
      },
    }
  );
}
