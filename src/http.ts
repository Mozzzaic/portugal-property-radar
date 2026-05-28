/**
 * Shared HTTP utility — retry logic + User-Agent rotation
 * Used by all scrapers to maximise success rate against anti-bot protection.
 */

import axios, { AxiosRequestConfig, AxiosResponse } from "axios";

// ── User-Agent pool ───────────────────────────────────────────────────────────

const USER_AGENTS = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
];

export function randomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

export function baseHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "User-Agent": randomUserAgent(),
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "pt-PT,pt;q=0.9,en-GB;q=0.8,en;q=0.7",
    "Accept-Encoding": "gzip, deflate, br",
    Connection: "keep-alive",
    "Upgrade-Insecure-Requests": "1",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    ...extra,
  };
}

export function jsonHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "User-Agent": randomUserAgent(),
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "pt-PT,pt;q=0.9,en;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
    Connection: "keep-alive",
    "Cache-Control": "no-cache",
    ...extra,
  };
}

// ── Retry with exponential back-off ──────────────────────────────────────────

const RETRYABLE_STATUSES = new Set([429, 503, 502, 504]);
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 3000;

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchWithRetry(
  url: string,
  config: AxiosRequestConfig = {},
  retries = MAX_RETRIES
): Promise<AxiosResponse> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // Rotate User-Agent on each attempt
      const headers = {
        ...baseHeaders(),
        ...(config.headers as Record<string, string> | undefined),
      };
      const response = await axios.get(url, {
        timeout: 20000,
        ...config,
        headers,
      });
      return response;
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const isRetryable = status !== undefined && RETRYABLE_STATUSES.has(status);
      const isLastAttempt = attempt === retries;

      if (isRetryable && !isLastAttempt) {
        const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 1000;
        console.warn(
          `[HTTP] ${status} on ${url} — retry ${attempt + 1}/${retries} in ${Math.round(delay / 1000)}s`
        );
        await sleep(delay);
        continue;
      }

      throw err;
    }
  }
  // Should never reach here
  throw new Error(`fetchWithRetry: exhausted retries for ${url}`);
}

// ── Polite delay between pages ────────────────────────────────────────────────

export async function politeSleep(minMs = 2000, maxMs = 4000): Promise<void> {
  await sleep(minMs + Math.random() * (maxMs - minMs));
}
