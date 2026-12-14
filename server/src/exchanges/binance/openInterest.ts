// Binance only gives open interest one coin at a time (/fapi/v1/openInterest),
// and there are ~520 coins. So we go through them in a loop, slowly enough to
// stay far below Binance's rate limit (2400 request weight per minute; each
// call costs 1):
//   - first round: one request every 100ms (all coins in about a minute)
//   - after that:  one request every 500ms (each coin refreshed every ~4-5 min)

import { parseOpenInterest } from "./normalize.ts";
import { getJson } from "./rest.ts";

const FIRST_ROUND_GAP_MS = 100;
const GAP_MS = 500;
const ERROR_PAUSE_MS = 5_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Calls `onValue(symbol, coins)` for each coin's open interest, forever, until stopped. */
export function startOpenInterestPoller(
  rawSymbols: readonly string[],
  onValue: (rawSymbol: string, coins: number) => void,
): { stop: () => void } {
  let stopped = false;

  async function run(): Promise<void> {
    let gap = FIRST_ROUND_GAP_MS;
    while (!stopped) {
      let failures = 0;
      for (const symbol of rawSymbols) {
        if (stopped) return;
        try {
          const raw = await getJson(`/fapi/v1/openInterest?symbol=${symbol}`);
          const coins = parseOpenInterest(raw);
          if (coins !== null) onValue(symbol, coins);
        } catch {
          failures++;
          await sleep(ERROR_PAUSE_MS); // back off a little, then carry on
        }
        await sleep(gap);
      }
      if (failures > 0) {
        console.warn(
          `Binance OI: ${failures} of ${rawSymbols.length} requests failed this round`,
        );
      }
      gap = GAP_MS;
    }
  }

  void run();
  return {
    stop() {
      stopped = true;
    },
  };
}
