import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config/constants";
import {
  fetchBeneficiariIdsPage,
  fetchOrgansCount,
  fetchOrganNamesPage,
} from "@/lib/api";

const STATIC_ROUTES = [
  "",
  "/about",
  "/subvencions",
  "/beneficiaris",
  "/organismes",
  "/legal",
] as const;

// Search engines commonly cap each sitemap file at 50,000 URLs.
// We keep a conservative 40,000 limit to leave headroom for growth and avoid edge-case overflows.
const URLS_PER_SITEMAP = 40000;
const MIN_ENTITY_SITEMAPS = 1;

function getChunkCount(total: number): number {
  return Math.max(MIN_ENTITY_SITEMAPS, Math.ceil(total / URLS_PER_SITEMAP));
}

export async function generateSitemaps(): Promise<Array<{ id: number }>> {
  const [totalBeneficiaris, totalOrgans] = await Promise.all([
    fetchBeneficiariIdsPage(0, Infinity).then((ids) => ids.length),
    fetchOrgansCount(),
  ]);
  // Keep at least one chunk per entity type even when counts fail temporarily.
  const beneficiariSitemapCount = getChunkCount(totalBeneficiaris);
  const organSitemapCount = getChunkCount(totalOrgans);
  const totalSitemaps = 1 + beneficiariSitemapCount + organSitemapCount; // id 0 is static routes.
  return Array.from({ length: totalSitemaps }, (_, id) => ({ id }));
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const rawId = await id;
  if (!/^\d+$/.test(rawId)) return [];
  const sitemapId = Number(rawId);
  if (!Number.isSafeInteger(sitemapId) || sitemapId < 0) return [];
  const now = new Date();

  if (sitemapId === 0) {
    return STATIC_ROUTES.map((route) => ({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: route === "" ? "daily" : "weekly",
      priority: route === "" ? 1 : 0.7,
    }));
  }

  const [totalBeneficiaris, totalOrgans] = await Promise.all([
    fetchBeneficiariIdsPage(0, Infinity).then((ids) => ids.length),
    fetchOrgansCount(),
  ]);
  const beneficiariSitemapCount = getChunkCount(totalBeneficiaris);
  const organSitemapCount = getChunkCount(totalOrgans);

  // Pages about people are noindex, so they are not listed.
  const beneficiariStart = 1;
  const organStart = beneficiariStart + beneficiariSitemapCount;
  const totalSitemaps = organStart + organSitemapCount;
  if (sitemapId >= totalSitemaps) return [];

  if (sitemapId >= beneficiariStart && sitemapId < organStart) {
    const offset = (sitemapId - beneficiariStart) * URLS_PER_SITEMAP;
    const beneficiariIds = await fetchBeneficiariIdsPage(offset, URLS_PER_SITEMAP);
    return beneficiariIds.map((beneficiariId) => ({
      url: `${SITE_URL}/beneficiaris/${encodeURIComponent(beneficiariId)}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    }));
  }

  const offset = (sitemapId - organStart) * URLS_PER_SITEMAP;
  const organNames = await fetchOrganNamesPage(offset, URLS_PER_SITEMAP);
  return organNames.map((organName) => ({
    url: `${SITE_URL}/organismes/${encodeURIComponent(organName)}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));
}
