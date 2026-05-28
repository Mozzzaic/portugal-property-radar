import { Listing } from "./types";

export interface ScoredListing extends Listing {
  score: number;
  is_aveiro_area: boolean;
  is_alentejo_area: boolean;
}

// ── Zones géographiques ───────────────────────────────────────────────────

const AVEIRO_AREA = [
  "aveiro",
  "ílhavo", "ilhavo",
  "ovar",
  "águeda", "agueda",
  "estarreja",
  "murtosa",
  "albergaria",
  "vagos",
  "oliveira do bairro",
  "anadia",
  "mealhada",
  "cantanhede",
];

// Alentejo côtier — ~30-40 min de la mer (Comporta, Porto Covo, Carvalhal...)
const ALENTEJO_COASTAL = [
  "grândola", "grandola",
  "santiago do cacém", "santiago do cacem",
  "alcácer do sal", "alcacer do sal",
  "sines",
  "cercal",
  "odemira",
];

// Alentejo intérieur — calme, très accessible
const ALENTEJO_INTERIOR = [
  "évora", "evora",
  "beja",
  "estremoz",
  "elvas",
  "portalegre",
  "ferreira do alentejo",
  "moura",
  "serpa",
  "vidigueira",
];

function normalizeStr(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function matchesAny(location: string, zones: string[]): boolean {
  const loc = normalizeStr(location);
  return zones.some((city) => loc.includes(normalizeStr(city)));
}

// ── Scoring ───────────────────────────────────────────────────────────────

export function scoreListing(listing: Listing): ScoredListing {
  let score = 0;
  const titleLower = listing.title.toLowerCase();
  const combinedText = `${listing.title} ${listing.location}`.toLowerCase();

  const aveiroArea = matchesAny(listing.location, AVEIRO_AREA);
  const alentejoCostal = matchesAny(listing.location, ALENTEJO_COASTAL);
  const alentejInterior = matchesAny(listing.location, ALENTEJO_INTERIOR);
  const isAlentejoArea = alentejoCostal || alentejInterior;

  // +3 — zone Aveiro (coup de cœur)
  if (aveiroArea) score += 3;

  // +3 — Alentejo côtier (très bien positionné)
  if (alentejoCostal) score += 3;

  // +2 — Alentejo intérieur
  if (alentejInterior) score += 2;

  // Prix
  if (listing.price < 120_000) {
    score += 3;
  } else if (listing.price < 150_000) {
    score += 2;
  } else if (listing.price <= 180_000) {
    score += 1;
  }

  // +1 — appartement (entretien facile pour retraités)
  if (listing.type === "apartamento") score += 1;

  // +2 — T2 ou T3 (critère fort pour un couple)
  if (/\bt[23]\b/i.test(titleLower)) score += 2;

  // +1 — remodelado / renovado
  if (titleLower.includes("remodelado") || titleLower.includes("renovado")) score += 1;

  // +1 — critères confort retraite
  if (
    combinedText.includes("elevador") ||
    combinedText.includes("rés do chão") ||
    combinedText.includes("res do chao") ||
    combinedText.includes("r/c") ||
    combinedText.includes("garagem") ||
    combinedText.includes("cozinha equipada")
  ) {
    score += 1;
  }

  // -2 — bien à rénover (travaux lourds déconseillés pour retraités)
  const RENOVATION_KEYWORDS = [
    "para recuperar",
    "para remodelar",
    "precisa obras",
    "necessita obras",
    "obras necessárias",
    "obras necessarias",
    "para restaurar",
    "ruína",
    "ruina",
    "degradado",
  ];
  if (RENOVATION_KEYWORDS.some((kw) => titleLower.includes(kw))) {
    score -= 2;
  }

  // Clamp [1, 10]
  score = Math.max(1, Math.min(10, score));

  return {
    ...listing,
    score,
    is_aveiro_area: aveiroArea,
    is_alentejo_area: isAlentejoArea,
  };
}

export function scoreListings(listings: Listing[]): ScoredListing[] {
  return listings
    .map(scoreListing)
    .sort((a, b) => b.score - a.score);
}
