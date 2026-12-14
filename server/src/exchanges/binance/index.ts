// Binance USDⓈ-M Futures, wrapped in the common ExchangeAdapter shape.

import type { ExchangeAdapter, FeedEvent } from "../types.ts";
import {
  buildSnapshot,
  DEFAULT_FUNDING_HOURS,
  parseFundingIntervals,
  parseStreamMessage,
  parseSymbols,
  type StreamContext,
} from "./normalize.ts";
import { startOpenInterestPoller } from "./openInterest.ts";
import { getJson } from "./rest.ts";
import { startBinanceStream } from "./socket.ts";

export function createBinanceAdapter(): ExchangeAdapter {
  // Filled in by loadSnapshot(), used later by startFeed().
  let displayOfRaw = new Map<string, string>(); // "BTCUSDT" -> "BTC"
  let rawOfDisplay = new Map<string, string>(); // "BTC" -> "BTCUSDT"
  let fundingHours = new Map<string, number>();
  /** Latest mark price per coin, needed to turn open interest (coins) into USD. */
  const markPrice = new Map<string, number>();

  return {
    id: "binance",
    name: "Binance",

    async loadSnapshot() {
      // Four requests at the same time; Promise.all waits for all of them.
      const [info, tickers, premium, fundingInfo] = await Promise.all([
        getJson("/fapi/v1/exchangeInfo"),
        getJson("/fapi/v1/ticker/24hr"),
        getJson("/fapi/v1/premiumIndex"),
        getJson("/fapi/v1/fundingInfo"),
      ]);
      const symbols = parseSymbols(info);
      displayOfRaw = new Map(symbols.map((s) => [s.raw, s.display]));
      rawOfDisplay = new Map(symbols.map((s) => [s.display, s.raw]));
      fundingHours = parseFundingIntervals(fundingInfo);

      const rows = buildSnapshot(symbols, tickers, premium, fundingHours);
      for (const row of rows) markPrice.set(row.symbol, row.price);
      return rows;
    },

    startFeed(symbols, onEvent) {
      const rawSymbols = symbols.flatMap((symbol) => {
        const raw = rawOfDisplay.get(symbol);
        return raw ? [raw] : [];
      });
      const ctx: StreamContext = {
        displayOf: (raw) => displayOfRaw.get(raw),
        fundingHoursOf: (raw) => fundingHours.get(raw) ?? DEFAULT_FUNDING_HOURS,
      };

      function emit(event: FeedEvent): void {
        if (event.type === "market" && event.changes.price !== undefined) {
          markPrice.set(event.symbol, event.changes.price);
        }
        onEvent(event);
      }

      const stream = startBinanceStream(rawSymbols, (json) => {
        for (const event of parseStreamMessage(json, ctx)) emit(event);
      });

      const poller = startOpenInterestPoller(rawSymbols, (raw, coins) => {
        const symbol = displayOfRaw.get(raw);
        const mark = symbol === undefined ? undefined : markPrice.get(symbol);
        if (symbol === undefined || mark === undefined) return;
        // Binance gives open interest in coins; multiply by price to get USD.
        emit({
          type: "market",
          symbol,
          changes: { openInterest: coins * mark },
        });
      });

      return {
        stop() {
          stream.stop();
          poller.stop();
        },
      };
    },
  };
}
