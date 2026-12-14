import type { ExchangeId } from "@screener/shared";
import { useEffect, useState } from "react";
import { DEFAULT_EXCHANGE, parseExchangeId } from "./exchanges.ts";

// The exchange picked in the header, saved in localStorage so the page
// opens on the same exchange next time.

const STORAGE_KEY = "screener.exchange";

export function useExchange(): [ExchangeId, (id: ExchangeId) => void] {
  const [exchange, setExchange] = useState<ExchangeId>(
    () =>
      parseExchangeId(window.localStorage.getItem(STORAGE_KEY)) ??
      DEFAULT_EXCHANGE,
  );

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, exchange);
  }, [exchange]);

  return [exchange, setExchange];
}
