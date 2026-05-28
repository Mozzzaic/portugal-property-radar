/**
 * Imovirtual.com scraper — API JSON (groupe OLX)
 *
 * Imovirtual fait partie du groupe OLX. Leur backend expose une API JSON
 * via le endpoint /api/search/v1/listings utilisé par leur SPA React.
 * On appelle l'API directement avec les bons headers, ce qui est bien plus
 * fiable que le scraping HTML d'une page server-rendered partielle.
 *
 * Si l'API renvoie une erreur ou change de format, on tombe en fallback HTML.
 */

import { fetchWithRetry, jsonHeaders, politeSleep } from "../http";
import * as cheerio from "cheerio";
import { Listing } from "../types";

const BASE_URL = "https://www.imovirtual.com";

// ── Tentative API JSON ────────────────────────────────────────────────────────

interface ImovirtualApiListing {
  id: string;
  title: string;
  slug?: string;
  totalPrice?: { value: number; currency: string };
  price?: { value: number };
  location?: { address?: { city?: { name: string }; county?: { name: string } } };
  estate?: string;  // "apartment" | "house" | ...
  url?: string;
}

interface ImovirtualApiResponse {
  data?: {
    searchAds?: {
      items?: ImovirtualApiListing[];
    };
    items?: ImovirtualApiListing[];
  };
  items?: ImovirtualApiListing[];
}

function normalizeTypeFromApi(estate: string): string {
  const lower = estate.toLowerCase();
  if (lower.includes("house") || lower.includes("moradia") || lower.includes("vivenda")) return "moradia";
  return "apartamento";
}

async function fetchJsonPage(type: "apartment" | "house", page: number): Promise<Listing[]> {
  const listings: Listing[] = [];

  const apiUrl =
    `${BASE_URL}/api/search/v1/listings` +
    `?estate=${type}&transaction=sell&priceMax=200000&page=${page}&limit=24`;

  try {
    const res = await fetchWithRetry(apiUrl, {
      headers: jsonHeaders({
        Referer: `${BASE_URL}/comprar/${type === "apartment" ? "apartamento" : "moradia"}/`,
        "X-Platform": "web",
      }),
    });

    const body = res.data as ImovirtualApiResponse;

    // Différents formats possibles selon la version d'API
    const items: ImovirtualApiListing[] =
      body?.data?.searchAds?.items ||
      body?.data?.items ||
      body?.items ||
      [];

    for (const item of items) {
      try {
        const price = item.totalPrice?.value || item.price?.value || 0;
        if (!price) continue;

        const location =
          item.location?.address?.city?.name ||
          item.location?.address?.county?.name ||
          "";

        const slug = item.slug || item.id;
        const listingUrl = item.url
          ? (item.url.startsWith("http") ? item.url : `${BASE_URL}${item.url}`)
          : `${BASE_URL}/pt/imovel/${slug}`;

        listings.push({
          unique_key: `imovirtual-${item.id}`,
          title: item.title || "",
          price,
          location,
          type: normalizeTypeFromApi(item.estate || type),
          url: listingUrl,
          source: "Imovirtual",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip malformed item */ }
    }
  } catch (err) {
    console.warn(`[Imovirtual] API page ${page} failed:`, (err as Error).message);
  }

  return listings;
}

// ── Fallback HTML ─────────────────────────────────────────────────────────────

async function fetchHtmlPage(url: string, typeLabel: string): Promise<Listing[]> {
  const listings: Listing[] = [];
  try {
    const res = await fetchWithRetry(url);
    const $ = cheerio.load(res.data);

    $("article[data-item-id]").each((_, el) => {
      try {
        const $el = $(el);
        const id = $el.attr("data-item-id");
        if (!id) return;

        const titleEl = $el.find("h3 a, [data-cy='listing-item-title'] a").first();
        const title = titleEl.text().trim() || $el.find("h3").text().trim();
        const href = titleEl.attr("href") || "";
        const listingUrl = href.startsWith("http") ? href : `${BASE_URL}${href}`;

        const priceRaw = $el.find("[data-cy='listing-item-price'], .css-1mojcj4").first().text().trim();
        const price = parseInt(priceRaw.replace(/\D/g, ""), 10) || 0;
        if (!title || price === 0) return;

        const location = $el
          .find("[data-cy='listing-item-address'], .css-19dkezj")
          .first()
          .text()
          .trim();

        listings.push({
          unique_key: `imovirtual-${id}`,
          title,
          price,
          location,
          type: typeLabel,
          url: listingUrl,
          source: "Imovirtual",
          scraped_at: new Date().toISOString(),
        });
      } catch { /* skip */ }
    });
  } catch (err) {
    console.warn(`[Imovirtual] HTML fallback failed: ${url} —`, (err as Error).message);
  }
  return listings;
}

// ── Orchestrateur ─────────────────────────────────────────────────────────────

export async function scrapeImovirtual(): Promise<Listing[]> {
  console.log("[Imovirtual] Starting scrape (JSON API + HTML fallback)...");
  const results: Listing[] = [];

  const types: Array<{ apiType: "apartment" | "house"; htmlPath: string; label: string }> = [
    { apiType: "apartment", htmlPath: "/comprar/apartamento/?search[filter_float_price:to]=200000", label: "apartamento" },
    { apiType: "house", htmlPath: "/comprar/moradia/?search[filter_float_price:to]=200000", label: "moradia" },
  ];

  for (const { apiType, htmlPath, label } of types) {
    let apiSucceeded = false;

    // Essayer l'API JSON en priorité
    for (let page = 1; page <= 3; page++) {
      const apiListings = await fetchJsonPage(apiType, page);
      if (apiListings.length > 0) {
        results.push(...apiListings);
        apiSucceeded = true;
        await politeSleep(1500, 3000);
      } else {
        break;
      }
    }

    // Fallback HTML si l'API n'a rien renvoyé
    if (!apiSucceeded) {
      console.log(`[Imovirtual] Falling back to HTML for ${label}`);
      for (let page = 1; page <= 3; page++) {
        const url = page === 1
          ? `${BASE_URL}${htmlPath}`
          : `${BASE_URL}${htmlPath}&page=${page}`;
        const htmlListings = await fetchHtmlPage(url, label);
        results.push(...htmlListings);
        if (htmlListings.length === 0) break;
        await politeSleep();
      }
    }
  }

  console.log(`[Imovirtual] Found ${results.length} listings.`);
  return results;
}
