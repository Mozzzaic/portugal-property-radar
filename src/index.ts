/**
 * Portugal Property Radar — entry point
 *
 * Flags:
 *   --dry-run    Print results to stdout, no email, no disk write
 *   --weekly     Send the weekly top-5 digest (Sunday mode)
 */

import { scrapeIdealista } from "./scrapers/idealista";
import { scrapeImovirtual } from "./scrapers/imovirtual";
import { scrapeSupercasa } from "./scrapers/supercasa";
import { scrapeSapo } from "./scrapers/sapo";
import { scrapeERA } from "./scrapers/era";
import { scrapeRemax } from "./scrapers/remax";
import { scrapeCentury21 } from "./scrapers/century21";
import { filterListings } from "./filter";
import { scoreListings, ScoredListing } from "./score";
import {
  loadSeen, saveSeen,
  deduplicateListings, markAsSeen,
  crossSourceDedup,
} from "./dedup";
import { sendDailyEmail, sendWeeklyEmail } from "./email";
import { appendToWeekly, clearWeeklyListings, getWeeklyTop } from "./weekly";

const isDryRun = process.argv.includes("--dry-run");
const isWeekly = process.argv.includes("--weekly");

function formatPrice(price: number): string {
  return price.toLocaleString("fr-FR") + " €";
}

function printDryRun(listings: ScoredListing[], label: string): void {
  console.log("\n════════════════════════════════════════════════════════");
  console.log(`  ${label} — ${listings.length} annonce(s)`);
  console.log("════════════════════════════════════════════════════════\n");

  if (listings.length === 0) {
    console.log("Aucune annonce à afficher.\n");
    return;
  }

  for (const l of listings) {
    const zone = l.is_aveiro_area ? " ⭐ Aveiro" : l.is_alentejo_area ? " 🌻 Alentejo" : "";
    const drop = l.price_drop ? ` 🔻 (était ${formatPrice(l.previous_price ?? 0)})` : "";
    console.log(`[Score ${l.score}/10]${zone}${drop}  ${l.title}`);
    console.log(`  Prix   : ${formatPrice(l.price)}`);
    console.log(`  Type   : ${l.type}`);
    console.log(`  Lieu   : ${l.location}`);
    console.log(`  Source : ${l.source}`);
    console.log(`  URL    : ${l.url}`);
    console.log();
  }
}

// ── Mode hebdomadaire ─────────────────────────────────────────────────────────

async function runWeekly(): Promise<void> {
  console.log("\n🏆 Portugal Property Radar — DIGEST HEBDOMADAIRE");

  const top = getWeeklyTop(5);
  if (top.length === 0) {
    console.log("Aucune annonce accumulée cette semaine — digest annulé.\n");
    return;
  }

  if (isDryRun) {
    printDryRun(top, "DIGEST HEBDOMADAIRE");
    return;
  }

  await sendWeeklyEmail(top);
  clearWeeklyListings();
  console.log("📋 weekly-listings.json remis à zéro pour la semaine prochaine.\n");
}

// ── Mode quotidien ────────────────────────────────────────────────────────────

async function runDaily(): Promise<void> {
  console.log(`\n🏠 Portugal Property Radar — démarrage [${new Date().toISOString()}]`);
  if (isDryRun) console.log("⚡ Mode dry-run activé — aucun email ne sera envoyé.\n");

  // 1. Scraping — 7 sources en parallèle
  console.log("📡 Scraping des 7 sources...");
  const results = await Promise.allSettled([
    scrapeIdealista(),
    scrapeImovirtual(),
    scrapeSupercasa(),
    scrapeSapo(),
    scrapeERA(),
    scrapeRemax(),
    scrapeCentury21(),
  ]);

  const allListings = results.flatMap((r) =>
    r.status === "fulfilled" ? r.value : []
  );
  console.log(`\n✅ Total brut : ${allListings.length} annonce(s)`);

  // 2. Filtrage (prix, type, zone, T0/T1)
  const filtered = filterListings(allListings);
  console.log(`🔍 Après filtrage : ${filtered.length} annonce(s)`);

  // 3. Déduplication cross-sources
  const dedupedCross = crossSourceDedup(filtered);
  console.log(`🔗 Après dédup cross-sources : ${dedupedCross.length} annonce(s)`);

  // 4. Déduplication temporelle + détection baisses de prix
  const seen = loadSeen();
  const { newListings, priceDropListings } = deduplicateListings(dedupedCross, seen);
  console.log(`🆕 Nouvelles annonces : ${newListings.length}`);
  console.log(`🔻 Baisses de prix : ${priceDropListings.length}`);

  if (newListings.length === 0 && priceDropListings.length === 0) {
    console.log("✉️  Aucune nouveauté — email non envoyé.\n");
    return;
  }

  // 5. Scoring
  const scoredNew = scoreListings(newListings);
  const scoredDrops = scoreListings(priceDropListings) as ScoredListing[];

  // 6. Accumulation hebdomadaire
  if (!isDryRun) {
    appendToWeekly(scoredNew);
    console.log(`📋 ${scoredNew.length} annonce(s) ajoutée(s) au digest hebdomadaire.`);
  }

  // 7. Dry-run
  if (isDryRun) {
    printDryRun(scoredNew, "DRY RUN — Nouvelles annonces");
    if (scoredDrops.length > 0) printDryRun(scoredDrops, "DRY RUN — Baisses de prix");
    return;
  }

  // 8. Envoi email
  await sendDailyEmail(scoredNew, scoredDrops);

  // 9. Mise à jour seen-listings (nouveaux + baisses de prix avec nouveau prix)
  markAsSeen(newListings, seen);
  markAsSeen(priceDropListings, seen); // met à jour le prix stocké
  saveSeen(seen);
  console.log(`💾 seen-listings.json mis à jour (${Object.keys(seen).length} entrées).`);

  console.log("\n🏁 Portugal Property Radar — terminé.\n");
}

// ── Dispatcher ────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  if (isWeekly) {
    await runWeekly();
  } else {
    await runDaily();
  }
}

main().catch((err) => {
  console.error("❌ Erreur critique :", err);
  process.exit(1);
});
