# 🏠 Portugal Property Radar

Scraper automatique d'annonces immobilières au Portugal. Tourne chaque matin à 8h UTC via GitHub Actions et envoie un email en français à la destinataire si de nouvelles annonces sont trouvées.

## Critères de recherche

- Type : appartements et maisons uniquement (sans terrain)
- Prix max : 200 000 €
- Zone exclue : région de Lisbonne (Lisboa, Setúbal, Loures, Sintra, Cascais, Amadora, Odivelas, Almada, Barreiro, Montijo)
- Sources : Idealista.pt, Imovirtual.com, Supercasa.pt, Casa.sapo.pt

## Structure

```
portugal-property-radar/
  src/
    scrapers/
      idealista.ts      # Scraper Idealista.pt
      imovirtual.ts     # Scraper Imovirtual.com
      supercasa.ts      # Scraper Supercasa.pt
      sapo.ts           # Scraper Casa.sapo.pt
    types.ts            # Interface Listing
    filter.ts           # Filtrage prix / type / zone
    score.ts            # Scoring 1–10
    dedup.ts            # Déduplication via JSON
    email.ts            # Template HTML + envoi Nodemailer
    index.ts            # Orchestrateur principal
  data/
    seen-listings.json  # Clés des annonces déjà vues (committées automatiquement)
  .github/workflows/
    radar.yml           # GitHub Actions cron
```

## Mise en place

### 1. Fork / clone le repo

```bash
git clone https://github.com/TON_COMPTE/portugal-property-radar.git
cd portugal-property-radar
npm install
```

### 2. Configurer les secrets GitHub

Dans **Settings → Secrets and variables → Actions**, ajouter :

| Secret | Description |
|--------|-------------|
| `EMAIL_USER` | Adresse Gmail expéditrice (ex: `radar.immo.portugal@gmail.com`) |
| `EMAIL_PASS` | Mot de passe d'application Gmail (pas le mot de passe du compte) |

Pour créer un mot de passe d'application Gmail : compte Google → Sécurité → Validation en deux étapes → Mots de passe des applications.

### 3. Tester en local (dry-run)

```bash
# Compiler
npm run build

# Lancer sans envoyer d'email
npm run dry-run

# Ou avec ts-node directement
npm run dev:dry
```

### 4. Déclenchement manuel

Dans l'onglet **Actions** du repo → **Portugal Property Radar** → **Run workflow**.

## Scoring

| Critère | Points |
|---------|--------|
| Zone Aveiro (Ílhavo, Ovar, Águeda, Estarreja, Murtosa, Albergaria, Vagos, Oliveira do Bairro) | +3 |
| Prix < 150 000 € | +2 |
| Prix entre 150 000 € et 180 000 € | +1 |
| Appartement (entretien plus facile) | +1 |
| Titre contient T2 ou T3 | +1 |
| Titre contient "remodelado" ou "renovado" | +1 |

Score final compris entre 1 et 10. Les annonces ≥ 7 sont affichées en vert, 5–6 en orange, < 5 en gris.

## Note sur le scraping

Les portails immobiliers portugais utilisent une protection anti-bot (Cloudflare, rate-limiting). Le scraper envoie des headers de navigateur réalistes et attend entre les pages, mais certaines sources peuvent bloquer ponctuellement les runners GitHub Actions. Dans ce cas :

- Idéalement, exécuter le cron depuis un IP résidentiel (ex: un VPS personnel) via `workflow_dispatch` + self-hosted runner.
- Ou ajouter un délai plus long entre les requêtes dans chaque scraper.
- Les sites bloqués sont ignorés sans faire échouer le pipeline — les autres sources continuent de fonctionner.
