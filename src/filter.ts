import { Listing } from "./types";

// ── Zones exclues (banlieue de Lisbonne) ────────────────────────────────────

const LISBON_METRO = [
  "lisboa", "setúbal", "setubal", "loures", "sintra", "cascais",
  "amadora", "odivelas", "almada", "barreiro", "montijo",
];

// ── Types de biens exclus (terrains, fermes, lots) ─────────────────────────

const EXCLUDED_TYPE_KEYWORDS = [
  "terreno", "lote", "quinta", "herdade",
  "isolada com terreno", "monte", "rural",
];

// ── Typologies trop petites pour un couple de retraités ────────────────────
// Exclure T0 (studio) et T1 (1 chambre)

const TOO_SMALL_PATTERNS = [
  /\bt0\b/i,
  /\bt1\b/i,
  /\bstudio\b/i,
  /\bestúdio\b/i,
  /\bestudio\b/i,
];

function normalizeStr(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function isExcludedType(listing: Listing): boolean {
  const combined = normalizeStr(`${listing.type} ${listing.title}`);
  return EXCLUDED_TYPE_KEYWORDS.some((kw) => combined.includes(normalizeStr(kw)));
}

function isLisbonMetro(listing: Listing): boolean {
  const loc = normalizeStr(listing.location);
  return LISBON_METRO.some((city) => loc.includes(normalizeStr(city)));
}

function isTooSmall(listing: Listing): boolean {
  const text = `${listing.title} ${listing.type}`;
  // Only exclude if T0/T1 is explicitly mentioned AND no bigger typology is also mentioned
  const hasT0orT1 = TOO_SMALL_PATTERNS.some((p) => p.test(text));
  if (!hasT0orT1) return false;
  // Keep it if a bigger typology is also in the title (e.g. "T1+1" or "T2")
  const hasBigger = /\bt[2-5]\b/i.test(text) || /t[2-5]\+/i.test(text);
  return !hasBigger;
}

export function filterListings(listings: Listing[]): Listing[] {
  return listings.filter((l) => {
    if (l.price > 200_000) return false;
    if (isExcludedType(l)) return false;
    if (!["apartamento", "moradia"].includes(l.type)) return false;
    if (isLisbonMetro(l)) return false;
    if (isTooSmall(l)) return false;
    return true;
  });
}
