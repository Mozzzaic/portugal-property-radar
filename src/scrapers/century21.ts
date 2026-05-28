/**
 * Century21.pt scraper
 */

import { fetchWithRetry, politeSleep } from "../http";
import * as cheerio from "cheerio";
import { Listing } from "../types";

const BASE_URL = "https://www.century21.pt";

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

    $("[class*='property'], [class*='imovel'], article, .card").each((_, el) => {
      try {
        const $el = $(el);
        const linkEl = $el.find("a[href*='/imoveis/'], a[href*='/property/']").first();
        const href = linkEl.attr("href") || $el.find("a").first().attr("href") || "";
        if (!href || href === "#") return;
        const listingUrl = href.startsWith("http") ? href : `${BASE_URL}${href}`;
        const idMatch = href.match(/\/([a-z0-9-]{6,})\/?$/i);
        if (!idMatch) return;

        const title =
          linkEl.attr("title") ||
          $el.find("h2, h3, [class*='title']").first().text().trim();
        const priceRaw = $el.find("[class*='price'], [class*='preco']").first().text().trim();
        const price = parsePrice(priceRaw);
        if (!title || price === 0) return;

        const location = $el.find("[class*='location'], [class*='local'], address").first().text().trim();

        listings.push({
          unique_key: `century21-${idMatch[1]}`,
          title, price, location,
          type: normalizeType(href, title),
          url: listingUrl,
          source: "Century21",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip */ }
    });
  } catch (err) {
    console.warn(`[Century21] Failed: ${url} —`, (err as Error).message);
  }
  return listings;
}

export async function scrapeCentury21(): Promise<Listing[]> {
  console.log("[Century21] Starting scrape...");
  const results: Listing[] = [];

  const searches = [
    `${BASE_URL}/imoveis/comprar/apartamento?preco_max=200000`,
    `${BASE_URL}/imoveis/comprar/moradia?preco_max=200000`,
  ];

  for (const baseUrl of searches) {
    for (let page = 1; page <= 3; page++) {
      const url = page === 1 ? baseUrl : `${baseUrl}&page=${page}`;
      const pageListings = await scrapePage(url);
      results.push(...pageListings);
      if (pageListings.length === 0) break;
      await politeSleep();
    }
  }

  console.log(`[Century21] Found ${results.length} listings.`);
  return results;
}
