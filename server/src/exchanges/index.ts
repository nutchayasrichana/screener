// The list of supported exchanges. To add one, write its adapter and add it here.

import type { ExchangeId } from "@screener/shared";
import { createBinanceAdapter } from "./binance/index.ts";
import { hyperliquid } from "./hyperliquid/index.ts";
import type { ExchangeAdapter } from "./types.ts";

export const ADAPTERS: readonly ExchangeAdapter[] = [
  hyperliquid,
  createBinanceAdapter(),
];

/** Used when a request doesn't say which exchange it wants. */
export const DEFAULT_EXCHANGE: ExchangeId = "hyperliquid";

/**
 * Reads the ?exchange= value from a request.
 * Missing -> the default exchange. Unknown -> null (the caller rejects it).
 */
export function parseExchange(
  value: string | null | undefined,
): ExchangeId | null {
  if (value === null || value === undefined || value === "") {
    return DEFAULT_EXCHANGE;
  }
  return ADAPTERS.find((adapter) => adapter.id === value)?.id ?? null;
}
