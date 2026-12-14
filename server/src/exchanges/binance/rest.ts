// Binance USDⓈ-M Futures public REST API. No API key needed.

const BASE_URL = "https://fapi.binance.com";

/** GETs a Binance endpoint and returns the parsed JSON (unchecked). */
export async function getJson(path: string): Promise<unknown> {
  const res = await fetch(BASE_URL + path, {
    // Give up after 10 seconds instead of hanging forever.
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Binance request ${path} failed: HTTP ${res.status}`);
  }
  return res.json();
}
