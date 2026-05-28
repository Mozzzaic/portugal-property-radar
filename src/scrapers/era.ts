/**
 * ERA Portugal scraper — era.pt
 */

import { fetchWithRetry, politeSleep } from "../http";
import * as cheerio from "cheerio";
import { Listing } from "../types";

const BASE_URL = "https://www.era.pt";

function parsePrice(raw: string): number {
  return parseInt(raw.replace(/\D/g, ""), 10) || 0;
}

function normalizeType(href: string, title: string): string {
  const combined = `${href} ${title}`.toLowerCase();
  if (combined.includes("moradia") || combined.includes("vivenda")) return "moradia";
  return "apartamento";
}

async function scrapePage(url: string): Promise<Listing[]> {
  const listings: Listing[] = [];
  try {
    const res = await fetchWithRetry(url);
    const $ = cheerio.load(res.data);

    $(".property-item, [class*='imovel'], article[data-id]").each((_, el) => {
      try {
        const $el = $(el);
        const linkEl = $el.find("a[href*='/imovel/'], a[href*='/property/']").first();
        const href = linkEl.attr("href") || "";
        if (!href) return;
        const listingUrl = href.startsWith("http") ? href : `${BASE_URL}${href}`;
        const idFromHref = href.match(/\/([a-z0-9-]{6,})\/?$/i)?.[1];
        if (!idFromHref) return;

        const title =
          linkEl.attr("title") ||
          linkEl.text().trim() ||
          $el.find("h2, h3, .title").first().text().trim();
        const priceRaw = $el.find("[class*='price'], .preco").first().text().trim();
        const price = parsePrice(priceRaw);
        if (!title || price === 0) return;

        const location = $el.find("[class*='location'], [class*='local'], address").first().text().trim();

        listings.push({
          unique_key: `era-${idFromHref}`,
          title, price, location,
          type: normalizeType(href, title),
          url: listingUrl,
          source: "ERA",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip */ }
    });
  } catch (err) {
    console.warn(`[ERA] Failed: ${url} —`, (err as Error).message);
  }
  return listings;
}

export async function scrapeERA(): Promise<Listing[]> {
  console.log("[ERA] Starting scrape...");
  const results: Listing[] = [];

  const searches = [
    `${BASE_URL}/comprar/apartamento?precomax=200000`,
    `${BASE_URL}/comprar/moradia?precomax=200000`,
  ];

  for (const baseUrl of searches) {
    for (let page = 1; page <= 3; page++) {
      const url = page === 1 ? baseUrl : `${baseUrl}&pagina=${page}`;
      const pageListings = await scrapePage(url);
      results.push(...pageListings);
      if (pageListings.length === 0) break;
      await politeSleep();
    }
  }

  console.log(`[ERA] Found ${results.length} listings.`);
  return results;
}
