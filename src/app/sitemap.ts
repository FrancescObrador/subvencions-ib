import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config/constants";
import { countAllPersonNames, listPersonNamesPage } from "@/lib/borme";
import {
  fetchBeneficiariIdsPage,
  fetchOrgansCount,
  fetchOrganNamesPage,
} from "@/lib/api";

const STATIC_ROUTES = [
  "",
  "/about",
  "/cli",
  "/subvencions",
  "/beneficiaris",
  "/organismes",
  "/persones",
  "/legal",
] as const;

// Search engines commonly cap each sitemap file at 50,000 URLs.
// We keep a conservative 40,000 limit to leave headroom for growth and avoid edge-case overflows.
const PERSONS_PER_SITEMAP = 40000;
const MIN_ENTITY_SITEMAPS = 1;

function getChunkCount(total: number): number {
  return Math.max(MIN_ENTITY_SITEMAPS, Math.ceil(total / PERSONS_PER_SITEMAP));
}

export async function generateSitemaps(): Promise<Array<{ id: number }>> {
  const [totalPersons, totalBeneficiaris, totalOrgans] = await Promise.all([
    countAllPersonNames(),
    fetchBeneficiariIdsPage(0, Infinity).then((ids) => ids.length),
    fetchOrgansCount(),
  ]);
  // Keep at least one chunk per entity type even when counts fail temporarily.
  const personSitemapCount = getChunkCount(totalPersons);
  const beneficiariSitemapCount = getChunkCount(totalBeneficiaris);
  const organSitemapCount = getChunkCount(totalOrgans);
  const totalSitemaps = 1 + personSitemapCount + beneficiariSitemapCount + organSitemapCount; // id 0 is static routes.
  return Array.from({ length: totalSitemaps }, (_, id) => ({ id }));
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const sitemapId = Number(await id);
  if (!Number.isFinite(sitemapId) || sitemapId < 0) return [];
  const now = new Date();

  if (sitemapId === 0) {
    return STATIC_ROUTES.map((route) => ({
      url: `${SITE_URL}${route}`,
      lastModified: now,
      changeFrequency: route === "" ? "daily" : "weekly",
      priority: route === "" ? 1 : 0.7,
    }));
  }

  const [totalPersons, totalBeneficiaris] = await Promise.all([countAllPersonNames(), fetchBeneficiariIdsPage(0, Infinity).then((ids) => ids.length)]);
  const personSitemapCount = getChunkCount(totalPersons);
  const beneficiariSitemapCount = getChunkCount(totalBeneficiaris);

  const personStart = 1;
  const beneficiariStart = personStart + personSitemapCount;
  const organStart = beneficiariStart + beneficiariSitemapCount;

  if (sitemapId >= personStart && sitemapId < beneficiariStart) {
    const offset = (sitemapId - personStart) * PERSONS_PER_SITEMAP;
    const personNames = await listPersonNamesPage(offset, PERSONS_PER_SITEMAP);
    return personNames.map((name) => ({
      url: `${SITE_URL}/persones/${encodeURIComponent(name)}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    }));
  }

  if (sitemapId >= beneficiariStart && sitemapId < organStart) {
    const offset = (sitemapId - beneficiariStart) * PERSONS_PER_SITEMAP;
    const beneficiariIds = await fetchBeneficiariIdsPage(offset, PERSONS_PER_SITEMAP);
    return beneficiariIds.map((beneficiariId) => ({
      url: `${SITE_URL}/beneficiaris/${encodeURIComponent(beneficiariId)}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    }));
  }

  const offset = (sitemapId - organStart) * PERSONS_PER_SITEMAP;
  const organNames = await fetchOrganNamesPage(offset, PERSONS_PER_SITEMAP);
  return organNames.map((organName) => ({
    url: `${SITE_URL}/organismes/${encodeURIComponent(organName)}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));
}
