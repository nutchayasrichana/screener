// Talks to Hyperliquid's public REST API. No API key needed.

const INFO_URL = "https://api.hyperliquid.xyz/info";

/** POSTs a request to /info and returns the parsed JSON (unchecked). */
async function postInfo(body: unknown): Promise<unknown> {
  const res = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Hyperliquid request failed: HTTP ${res.status}`);
  }
  return res.json();
}

/** Downloads one coin's 1-minute candles from `since` until now. */
export function fetchCandleSnapshot(
  coin: string,
  since: number,
): Promise<unknown> {
  return postInfo({
    type: "candleSnapshot",
    req: { coin, interval: "1m", startTime: since, endTime: Date.now() },
  });
}

/** Downloads metadata + live numbers for every perp in one request. */
export async function fetchMetaAndAssetCtxs(): Promise<unknown> {
  const res = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    // Give up after 10 seconds instead of hanging forever.
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Hyperliquid request failed: HTTP ${res.status}`);
  }
  // We return `unknown` on purpose: data from the internet is not trusted.
  // normalizeMarkets() checks its shape before using it.
  return res.json();
}
