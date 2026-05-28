import nodemailer from "nodemailer";
import { ScoredListing } from "./score";

const RECIPIENT = "lidia.pinheiro.d@gmail.com";
// CC temporaire pour suivi — à retirer quand le radar est bien calé
const CC = "david.pinheiro.d@gmail.com";

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatPrice(price: number): string {
  return price.toLocaleString("fr-FR") + " €";
}

function scoreColor(score: number): string {
  if (score >= 7) return "#2e7d32";
  if (score >= 5) return "#e65100";
  return "#616161";
}

function typeBadge(type: string): string {
  const label = type === "apartamento" ? "Appartement" : "Maison";
  const color = type === "apartamento" ? "#1565c0" : "#6a1b9a";
  return `<span style="display:inline-block;padding:2px 8px;border-radius:12px;font-size:12px;font-weight:600;background:${color};color:#fff;">${label}</span>`;
}

function sourceBadge(source: string): string {
  return `<span style="display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;background:#eceff1;color:#546e7a;border:1px solid #cfd8dc;">${source}</span>`;
}

function areaFlag(l: ScoredListing): string {
  if (l.is_aveiro_area) return `<span style="font-size:15px;margin-left:6px;" title="Zone Aveiro — coup de cœur !">⭐</span>`;
  if (l.is_alentejo_area) return `<span style="font-size:15px;margin-left:6px;" title="Alentejo — calme & proche mer">🌻</span>`;
  return "";
}

function priceDropBadge(listing: ScoredListing): string {
  if (!listing.price_drop || !listing.previous_price) return "";
  const diff = listing.previous_price - listing.price;
  const diffFormatted = diff.toLocaleString("fr-FR");
  return `<div style="display:inline-block;background:#b71c1c;color:#fff;border-radius:6px;padding:3px 10px;font-size:12px;font-weight:700;margin-bottom:8px;">
    🔻 Prix baissé — économie de ${diffFormatted} € (était ${formatPrice(listing.previous_price)})
  </div><br>`;
}

function listingCard(listing: ScoredListing, rank?: number): string {
  const flag = areaFlag(listing);
  const rankBadge = rank !== undefined
    ? `<span style="font-size:11px;background:#ffd54f;color:#5d4037;border-radius:4px;padding:1px 6px;margin-right:8px;font-weight:700;">#${rank}</span>`
    : "";

  return `
  <div style="
    background:#fff;
    border:1px solid #e0e0e0;
    border-left:4px solid ${scoreColor(listing.score)};
    border-radius:8px;
    padding:20px 24px;
    margin-bottom:16px;
    font-family:Arial,Helvetica,sans-serif;
  ">
    ${priceDropBadge(listing)}
    <div style="display:flex;align-items:flex-start;margin-bottom:10px;">
      <div style="flex:1;">
        ${rankBadge}<span style="
          display:inline-block;
          background:${scoreColor(listing.score)};
          color:#fff;
          border-radius:50%;
          width:28px;height:28px;
          line-height:28px;
          text-align:center;
          font-size:13px;
          font-weight:700;
          margin-right:10px;
          vertical-align:middle;
        ">${listing.score}</span>
        <strong style="font-size:15px;color:#212121;vertical-align:middle;">${listing.title}</strong>${flag}
      </div>
    </div>
    <div style="margin-bottom:10px;">
      <span style="font-size:13px;color:#546e7a;">📍 ${listing.location || "Localisation non précisée"}</span>
      <span style="display:block;font-size:22px;font-weight:700;color:#212121;margin-top:4px;">${formatPrice(listing.price)}</span>
    </div>
    <div style="margin-bottom:14px;">
      ${typeBadge(listing.type)}&nbsp;&nbsp;${sourceBadge(listing.source)}
    </div>
    <a href="${listing.url}" target="_blank" style="
      display:inline-block;padding:9px 20px;
      background:#1976d2;color:#fff;border-radius:6px;
      text-decoration:none;font-size:14px;font-weight:600;
    ">Voir l'annonce →</a>
  </div>`;
}

// ── Email quotidien ──────────────────────────────────────────────────────────

function buildDailyHtml(listings: ScoredListing[]): string {
  const today = new Date().toLocaleDateString("fr-FR", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Portugal Property Radar</title></head>
  <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:640px;margin:32px auto;padding:0 16px;">

    <div style="background:#1565c0;border-radius:10px 10px 0 0;padding:24px 28px;color:#fff;">
      <div style="font-size:26px;margin-bottom:6px;">🏠 Portugal Property Radar</div>
      <div style="font-size:14px;opacity:0.85;">${today}</div>
      <div style="margin-top:12px;font-size:16px;font-weight:600;">
        ${listings.length} nouvelle${listings.length > 1 ? "s" : ""} annonce${listings.length > 1 ? "s" : ""} trouvée${listings.length > 1 ? "s" : ""} aujourd'hui !
      </div>
    </div>

    <div style="background:#e3f2fd;padding:14px 28px;font-size:13px;color:#0d47a1;border-left:4px solid #1565c0;margin-bottom:4px;">
      Bonjour ! Voici les nouvelles annonces immobilières au Portugal correspondant à vos critères :
      <strong>appartements et maisons à moins de 200 000 €, hors région de Lisbonne.</strong>
      Les annonces ⭐ sont dans la zone d'Aveiro, les 🌻 en Alentejo.
    </div>

    <div style="background:#fff;padding:10px 28px;font-size:12px;color:#757575;border-bottom:1px solid #e0e0e0;margin-bottom:20px;">
      Score : <span style="color:#2e7d32;font-weight:600;">● ≥ 7 Excellent</span> &nbsp;
      <span style="color:#e65100;font-weight:600;">● 5–6 Bon</span> &nbsp;
      <span style="color:#616161;font-weight:600;">● &lt; 5 Correct</span>
    </div>

    ${listings.map((l) => listingCard(l)).join("\n")}

    <div style="text-align:center;font-size:11px;color:#9e9e9e;padding:20px 0 8px;border-top:1px solid #e0e0e0;margin-top:10px;">
      Ce message est généré automatiquement. Les prix et disponibilités sont à vérifier directement sur les sites sources.
      <br>Portugal Property Radar — mise à jour quotidienne à 10h et 12h.
    </div>
  </div></body></html>`;
}

// ── Email digest hebdomadaire (dimanche) ─────────────────────────────────────

function buildWeeklyHtml(listings: ScoredListing[]): string {
  const today = new Date().toLocaleDateString("fr-FR", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Portugal Property Radar — Bilan de la semaine</title></head>
  <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:640px;margin:32px auto;padding:0 16px;">

    <div style="background:#4a148c;border-radius:10px 10px 0 0;padding:24px 28px;color:#fff;">
      <div style="font-size:26px;margin-bottom:6px;">🏆 Portugal Property Radar — Bilan de la semaine</div>
      <div style="font-size:14px;opacity:0.85;">${today}</div>
      <div style="margin-top:12px;font-size:16px;font-weight:600;">
        Le top ${listings.length} de la semaine, sélectionné pour vous.
      </div>
    </div>

    <div style="background:#f3e5f5;padding:14px 28px;font-size:13px;color:#4a148c;border-left:4px solid #7b1fa2;margin-bottom:20px;">
      Bonjour ! Voici le résumé des meilleures annonces de la semaine. Ces biens ont été sélectionnés parmi toutes les annonces détectées ces 7 derniers jours.
    </div>

    ${listings.map((l, i) => listingCard(l, i + 1)).join("\n")}

    <div style="text-align:center;font-size:11px;color:#9e9e9e;padding:20px 0 8px;border-top:1px solid #e0e0e0;margin-top:10px;">
      Récapitulatif hebdomadaire — Portugal Property Radar.
      <br>Les annonces seront remises à zéro la semaine prochaine.
    </div>
  </div></body></html>`;
}

// ── Envoi ────────────────────────────────────────────────────────────────────

async function createTransporter() {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) {
    throw new Error("EMAIL_USER et EMAIL_PASS doivent être définis dans les variables d'environnement.");
  }
  return {
    transport: nodemailer.createTransport({ service: "gmail", auth: { user, pass } }),
    user,
  };
}

export async function sendDailyEmail(listings: ScoredListing[], priceDrops: ScoredListing[] = []): Promise<void> {
  const { transport, user } = await createTransporter();
  const total = listings.length + priceDrops.length;
  const dropPart = priceDrops.length > 0 ? ` + ${priceDrops.length} baisse${priceDrops.length > 1 ? "s" : ""} de prix 🔻` : "";
  const subject = `🏠 Portugal Property Radar — ${listings.length} nouvelle${listings.length > 1 ? "s" : ""} annonce${listings.length > 1 ? "s" : ""}${dropPart}`;

  await transport.sendMail({
    from: `"Portugal Property Radar" <${user}>`,
    to: RECIPIENT,
    cc: CC,
    subject,
    html: buildDailyHtml([...listings, ...priceDrops]),
  });

  console.log(`[Email] Quotidien envoyé à ${RECIPIENT} (CC: ${CC}) — ${total} annonce(s) dont ${priceDrops.length} baisse(s) de prix.`);
}

export async function sendWeeklyEmail(listings: ScoredListing[]): Promise<void> {
  const { transport, user } = await createTransporter();
  const subject = `🏆 Portugal Property Radar — Bilan de la semaine (top ${listings.length})`;

  await transport.sendMail({
    from: `"Portugal Property Radar" <${user}>`,
    to: RECIPIENT,
    cc: CC,
    subject,
    html: buildWeeklyHtml(listings),
  });

  console.log(`[Email] Digest hebdomadaire envoyé — top ${listings.length} annonces.`);
}
