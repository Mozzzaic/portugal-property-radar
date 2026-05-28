/**
 * Idealista.pt scraper
 * NOTE: Idealista enforces aggressive bot-detection (Cloudflare).
 * fetchWithRetry handles 429/503 with exponential back-off + UA rotation.
 */

import { fetchWithRetry, politeSleep } from "../http";
import * as cheerio from "cheerio";
import { Listing } from "../types";

const BASE_URL = "https://www.idealista.pt";

function normalizeType(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("moradia")) return "moradia";
  return "apartamento";
}

function parsePrice(raw: string): number {
  return parseInt(raw.replace(/\D/g, ""), 10) || 0;
}

async function scrapePage(url: string): Promise<Listing[]> {
  const listings: Listing[] = [];
  try {
    const response = await fetchWithRetry(url);
    const $ = cheerio.load(response.data);

    $("article.item").each((_, el) => {
      try {
        const $el = $(el);
        const idAttr = $el.attr("data-adid") || $el.find("[data-adid]").attr("data-adid");
        if (!idAttr) return;

        const titleEl = $el.find("a.item-link");
        const title = titleEl.attr("title") || titleEl.text().trim();
        const href = titleEl.attr("href") || "";
        const listingUrl = href.startsWith("http") ? href : `${BASE_URL}${href}`;

        const priceRaw = $el.find(".item-price").first().text().trim();
        const price = parsePrice(priceRaw);
        if (!title || price === 0) return;

        const locationRaw =
          $el.find(".item-detail-char .item-detail").first().text().trim() ||
          $el.find(".item-location").text().trim();

        const detailsText = $el.find(".item-detail-char").text().toLowerCase();
        const typeRaw = detailsText.includes("moradia") ? "moradia" : "apartamento";

        listings.push({
          unique_key: `idealista-${idAttr}`,
          title,
          price,
          location: locationRaw,
          type: normalizeType(typeRaw),
          url: listingUrl,
          source: "Idealista",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip malformed card */ }
    });
  } catch (err) {
    console.warn(`[Idealista] Failed: ${url} —`, (err as Error).message);
  }
  return listings;
}

export async function scrapeIdealista(): Promise<Listing[]> {
  console.log("[Idealista] Starting scrape...");
  const results: Listing[] = [];

  const searchPaths = [
    "/venda/habitacoes-apartamentos/portugal/?preco-max=200000&ordenado-por=fecha-publicacion-desc",
    "/venda/moradias/portugal/?preco-max=200000&ordenado-por=fecha-publicacion-desc",
  ];

  for (const path of searchPaths) {
    for (let page = 1; page <= 3; page++) {
      const url = `${BASE_URL}${path}&pagina=${page}`;
      const pageListings = await scrapePage(url);
      results.push(...pageListings);
      if (pageListings.length === 0) break;
      await politeSleep();
    }
  }

  console.log(`[Idealista] Found ${results.length} listings.`);
  return results;
}
