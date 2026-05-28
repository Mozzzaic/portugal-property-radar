/**
 * Casa.sapo.pt scraper
 */

import { fetchWithRetry, politeSleep } from "../http";
import * as cheerio from "cheerio";
import { Listing } from "../types";

const BASE_URL = "https://casa.sapo.pt";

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

    $(".searchResultProperty, .property-item, article[class*='property']").each((_, el) => {
      try {
        const $el = $(el);
        const titleEl = $el
          .find("a[href*='/comprar/'], a[href*='/venda/'], a.property-title")
          .first();
        const href = titleEl.attr("href") || $el.find("a").first().attr("href") || "";
        const listingUrl = href.startsWith("http") ? href : `${BASE_URL}${href}`;
        const idMatch = href.match(/\/([\w-]{8,})\/?$/);
        if (!idMatch) return;

        const title =
          titleEl.attr("title") ||
          titleEl.text().trim() ||
          $el.find("h2, h3, .title").first().text().trim();

        const priceRaw = $el.find(".property-price, [class*='price']").first().text().trim();
        const price = parsePrice(priceRaw);
        if (!title || price === 0) return;

        const location = $el
          .find(".property-location, [class*='location'], .zone")
          .first()
          .text()
          .trim();

        listings.push({
          unique_key: `sapo-${idMatch[1]}`,
          title,
          price,
          location,
          type: normalizeType(href),
          url: listingUrl,
          source: "Sapo",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip */ }
    });
  } catch (err) {
    console.warn(`[Sapo] Failed: ${url} —`, (err as Error).message);
  }
  return listings;
}

export async function scrapeSapo(): Promise<Listing[]> {
  console.log("[Sapo] Starting scrape...");
  const results: Listing[] = [];

  const searches = [
    `${BASE_URL}/comprar/apartamento/?precomax=200000`,
    `${BASE_URL}/comprar/moradia/?precomax=200000`,
  ];

  for (const baseUrl of searches) {
    for (let page = 0; page <= 2; page++) {
      const url = page === 0 ? baseUrl : `${baseUrl}&page=${page}`;
      const pageListings = await scrapePage(url);
      results.push(...pageListings);
      if (pageListings.length === 0) break;
      await politeSleep();
    }
  }

  console.log(`[Sapo] Found ${results.length} listings.`);
  return results;
}
