import * as fs from "fs";
import * as path from "path";
import { Listing } from "./types";

const DATA_FILE = path.resolve(__dirname, "../data/seen-listings.json");

// ── Format du fichier seen-listings.json ────────────────────────────────────
// { "idealista-123": 150000, "imovirtual-456": 180000, ... }
// Migration transparente depuis l'ancien format (string[])

type SeenMap = Record<string, number>; // unique_key → dernier prix vu

export function loadSeen(): SeenMap {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw);

    // Migration : ancien format = string[]
    if (Array.isArray(parsed)) {
      console.log("[Dedup] Migration seen-listings.json → nouveau format (key: price)");
      const migrated: SeenMap = {};
      for (const key of parsed as string[]) {
        migrated[key] = 0; // prix inconnu → 0 (pas de détection de baisse sur la 1re migration)
      }
      saveSeen(migrated);
      return migrated;
    }

    return parsed as SeenMap;
  } catch {
    return {};
  }
}

export function saveSeen(seen: SeenMap): void {
  fs.writeFileSync(DATA_FILE, JSON.stringify(seen, null, 2), "utf-8");
}

// ── Détection des baisses de prix ────────────────────────────────────────────

export interface DeduplicationResult {
  newListings: Listing[];         // Jamais vus
  priceDropListings: Listing[];   // Déjà vus mais prix baissé
}

export function deduplicateListings(listings: Listing[], seen: SeenMap): DeduplicationResult {
  const newListings: Listing[] = [];
  const priceDropListings: Listing[] = [];

  for (const l of listings) {
    if (!(l.unique_key in seen)) {
      // Jamais vu → nouveau
      newListings.push(l);
    } else {
      const previousPrice = seen[l.unique_key];
      // Prix significativement baissé (> 1 000 €) et connu (> 0)
      if (previousPrice > 0 && l.price < previousPrice - 1000) {
        priceDropListings.push({
          ...l,
          price_drop: true,
          previous_price: previousPrice,
        });
      }
      // Sinon déjà vu, même prix → ignorer
    }
  }

  return { newListings, priceDropListings };
}

export function markAsSeen(listings: Listing[], seen: SeenMap): void {
  for (const l of listings) {
    seen[l.unique_key] = l.price;
  }
}

// ── Déduplication cross-sources ──────────────────────────────────────────────

const SOURCE_PRIORITY: Record<string, number> = {
  Idealista: 1,
  Imovirtual: 2,
  ERA: 3,
  Remax: 4,
  Century21: 5,
  Supercasa: 6,
  Sapo: 7,
};

function normalizeLocation(loc: string): string {
  return loc
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/[\s,]+/)[0];
}

function isSameListing(a: Listing, b: Listing): boolean {
  if (a.unique_key === b.unique_key) return true;
  const locA = normalizeLocation(a.location);
  const locB = normalizeLocation(b.location);
  if (!locA || !locB || locA !== locB) return false;
  return Math.abs(a.price - b.price) <= 2000;
}

export function crossSourceDedup(listings: Listing[]): Listing[] {
  const kept: Listing[] = [];

  for (const candidate of listings) {
    const dupIdx = kept.findIndex((k) => isSameListing(k, candidate));
    if (dupIdx === -1) {
      kept.push(candidate);
    } else {
      const existing = kept[dupIdx];
      const ep = SOURCE_PRIORITY[existing.source] ?? 99;
      const cp = SOURCE_PRIORITY[candidate.source] ?? 99;
      if (cp < ep) kept[dupIdx] = candidate;
    }
  }

  return kept;
}
