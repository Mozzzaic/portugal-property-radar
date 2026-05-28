import * as fs from "fs";
import * as path from "path";
import { ScoredListing } from "./score";

const WEEKLY_FILE = path.resolve(__dirname, "../data/weekly-listings.json");

// Max annonces accumulées dans le fichier hebdo (évite la croissance infinie)
const MAX_WEEKLY_STORED = 100;

export function loadWeeklyListings(): ScoredListing[] {
  try {
    const raw = fs.readFileSync(WEEKLY_FILE, "utf-8");
    return JSON.parse(raw) as ScoredListing[];
  } catch {
    return [];
  }
}

export function appendToWeekly(listings: ScoredListing[]): void {
  const existing = loadWeeklyListings();

  // Éviter les doublons (unique_key)
  const existingKeys = new Set(existing.map((l) => l.unique_key));
  const newOnes = listings.filter((l) => !existingKeys.has(l.unique_key));

  const combined = [...existing, ...newOnes]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_WEEKLY_STORED);

  fs.writeFileSync(WEEKLY_FILE, JSON.stringify(combined, null, 2), "utf-8");
}

export function clearWeeklyListings(): void {
  fs.writeFileSync(WEEKLY_FILE, JSON.stringify([], null, 2), "utf-8");
}

export function getWeeklyTop(n = 5): ScoredListing[] {
  return loadWeeklyListings().slice(0, n);
}
