import type { ExchangeId } from "@screener/shared";

// The exchanges the user can pick in the header, in menu order.
export const EXCHANGES: readonly { id: ExchangeId; label: string }[] = [
  { id: "hyperliquid", label: "Hyperliquid" },
  { id: "binance", label: "Binance" },
];

export const DEFAULT_EXCHANGE: ExchangeId = "hyperliquid";

/** Checks that some text (e.g. from localStorage) is a known exchange id. */
export function parseExchangeId(text: string | null): ExchangeId | null {
  return EXCHANGES.find((exchange) => exchange.id === text)?.id ?? null;
}
