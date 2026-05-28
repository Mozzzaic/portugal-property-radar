export interface Listing {
  unique_key: string;      // e.g. "idealista-12345678"
  title: string;
  price: number;
  location: string;        // city/freguesia as returned by the site
  type: string;            // "apartamento" | "moradia"
  url: string;
  source: string;          // "Idealista" | "Imovirtual" | "Supercasa" | "Sapo" | "ERA" | "Remax" | "Century21"
  scraped_at: string;      // ISO 8601
  // Price drop fields — set by dedup pipeline when a price decrease is detected
  price_drop?: boolean;
  previous_price?: number;
}
