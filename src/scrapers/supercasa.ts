/**
 * Supercasa.pt scraper
 */

import { fetchWithRetry, politeSleep } from "../http";
import * as cheerio from "cheerio";
import { Listing } from "../types";

const BASE_URL = "https://supercasa.pt";

function parsePrice(raw: string): number {
  return parseInt(raw.replace(/\D/g, ""), 10) || 0;
}

function normalizeType(href: string): string {
  return href.includes("moradia") ? "moradia" : "apartamento";
}

async function scrapePage(url: string): Promise<Listing[]> {
  const listings: Listing[] = [];
  try {
    const response = await fetchWithRetry(url);
    const $ = cheerio.load(response.data);

    $("article.card-property, .imovel, [class*='property-card']").each((_, el) => {
      try {
        const $el = $(el);
        const titleEl = $el.find("a[href*='/comprar/']").first();
        const href = titleEl.attr("href") || $el.find("a").first().attr("href") || "";
        const listingUrl = href.startsWith("http") ? href : `${BASE_URL}${href}`;
        const idMatch = href.match(/(\d{6,})/);
        if (!idMatch) return;

        const title =
          titleEl.attr("title") ||
          titleEl.text().trim() ||
          $el.find("h2, h3, .title").first().text().trim();

        const priceRaw = $el.find(".price, [class*='price']").first().text().trim();
        const price = parsePrice(priceRaw);
        if (!title || price === 0) return;

        const location = $el.find(".location, [class*='location'], address").first().text().trim();

        listings.push({
          unique_key: `supercasa-${idMatch[1]}`,
          title,
          price,
          location,
          type: normalizeType(href),
          url: listingUrl,
          source: "Supercasa",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip */ }
    });
  } catch (err) {
    console.warn(`[Supercasa] Failed: ${url} —`, (err as Error).message);
  }
  return listings;
}

export async function scrapeSupercasa(): Promise<Listing[]> {
  console.log("[Supercasa] Starting scrape...");
  const results: Listing[] = [];

  const searches = [
    `${BASE_URL}/comprar/apartamento/?preco_max=200000`,
    `${BASE_URL}/comprar/moradia/?preco_max=200000`,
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

  console.log(`[Supercasa] Found ${results.length} listings.`);
  return results;
}
