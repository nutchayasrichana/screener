// A "rolling window" for one coin: recent prices and trades kept in memory,
// used to compute 1m / 5m / 15m price change and 5m / 15m volume.
//
// "Rolling" means the window always ends at "now" and slides forward over time;
// data older than the window is thrown away (pruned).
//
// Every method takes the current time as a parameter instead of calling Date.now().
// That lets tests use fake times like 0, 60_000, 300_000.
//
// Data comes from two places:
// - live: prices and trades from the WebSocket, from `startedAt` onwards
// - history ("backfill"): 1-minute candles from before `startedAt`, added once
//   at startup so the columns don't have to wait 15 minutes

import type { Candle } from "./exchanges/types.ts";

export const MINUTE_MS = 60_000;
/** How far back we keep prices: the longest change we show (15m). */
export const PRICE_HISTORY_MS = 15 * MINUTE_MS;
/** How far back we keep trades: the longest volume we show (15m). */
export const TRADE_HISTORY_MS = 15 * MINUTE_MS;
/** The mini chart shows one point every 30s over 15 minutes. */
export const SPARKLINE_POINTS = 30;
/** Store at most one price sample per second, to keep memory small. */
const SAMPLE_INTERVAL_MS = 1_000;
/** Trades are added up per second (one "bucket" per second), to keep memory small. */
const BUCKET_MS = 1_000;
/**
 * How long we remember trade ids, to catch the same trade sent twice
 * (exchanges re-send recent trades after a reconnect). Trades older than this
 * can't be checked, so they are ignored.
 */
export const DEDUPE_WINDOW_MS = MINUTE_MS;

interface PriceSample {
  time: number;
  price: number;
}

/** All trades from one second, added together. */
interface TradeBucket {
  /** Start of the second (ms), e.g. 12_000 for trades from 12.000s to 12.999s. */
  start: number;
  /** Total USD traded in this second (price * size of every trade). */
  notional: number;
}

export class RollingWindow {
  private prices: PriceSample[] = [];
  /** Oldest first. At most 900 buckets (15 minutes x 60 seconds). */
  private buckets: TradeBucket[] = [];
  /** Recent trade ids -> trade time, only for the last DEDUPE_WINDOW_MS. */
  private recentIds = new Map<number, number>();
  /** Trades at or before this time are too old to check for duplicates. */
  private dedupeCutoff = Number.NEGATIVE_INFINITY;
  private latestPrice: number | null = null;
  /** We know every trade from this time on (live, plus history if loaded). */
  private coveredSince: number;

  /** @param startedAt when we started watching this coin live (ms). */
  constructor(private readonly startedAt: number) {
    this.coveredSince = startedAt;
  }

  /** Records a new price seen at `time`. */
  addPrice(time: number, price: number): void {
    this.latestPrice = price;
    const last = this.prices.at(-1);
    if (!last || time - last.time >= SAMPLE_INTERVAL_MS) {
      this.prices.push({ time, price });
    }
  }

  /**
   * Records a trade. Returns false if it was ignored: the same id was already
   * recorded, or the trade is too old to check for that.
   */
  addTrade(time: number, notional: number, id: number): boolean {
    // Trades from before we started watching come from history instead.
    if (time < this.startedAt) return false;
    if (time <= this.dedupeCutoff || this.recentIds.has(id)) return false;
    this.recentIds.set(id, time);

    // Find this trade's second. Trades usually arrive in order, so we look
    // from the newest bucket backwards and almost always stop right away.
    const start = Math.floor(time / BUCKET_MS) * BUCKET_MS;
    let i = this.buckets.length;
    while (i > 0 && (this.buckets[i - 1]?.start ?? 0) > start) i--;
    const bucket = this.buckets[i - 1];
    if (bucket?.start === start) {
      bucket.notional += notional;
    } else {
      // A new second: insert a bucket at position i (usually the end).
      this.buckets.splice(i, 0, { start, notional });
    }
    return true;
  }

  /**
   * Adds past 1-minute candles from before we started watching live.
   * `since` is the time the candles were requested from, and `fetchedAt`
   * when they arrived. Only the part before `startedAt` is used, because the
   * live feed already covers the rest.
   */
  addHistory(
    candles: readonly Candle[],
    since: number,
    fetchedAt: number,
  ): void {
    const sorted = [...candles].sort((a, b) => a.start - b.start);
    const firstLiveTime = this.prices[0]?.time ?? Number.POSITIVE_INFINITY;

    // Prices: the open of the first minute, then each minute's close at the
    // end of that minute. Skip any that overlap the live prices.
    const pastPrices: PriceSample[] = [];
    const first = sorted[0];
    if (first) pastPrices.push({ time: first.start, price: first.open });
    for (const candle of sorted) {
      pastPrices.push({ time: candle.start + MINUTE_MS, price: candle.close });
    }
    this.prices = [
      ...pastPrices.filter((sample) => sample.time < firstLiveTime),
      ...this.prices,
    ];

    // Volume: we only know each minute's total, so spread it evenly over the
    // seconds of that minute. The current minute is only partly over, so
    // spread its volume over the part that has passed (until fetchedAt).
    const pastBuckets: TradeBucket[] = [];
    for (const candle of sorted) {
      const elapsed = Math.min(MINUTE_MS, fetchedAt - candle.start);
      if (elapsed <= 0) continue;
      const perMs = candle.notional / elapsed;
      const end = Math.min(candle.start + elapsed, this.startedAt);
      for (let start = candle.start; start < end; start += BUCKET_MS) {
        const ms = Math.min(BUCKET_MS, end - start);
        pastBuckets.push({ start, notional: perMs * ms });
      }
    }
    // The last past bucket may be the same second as the first live one.
    const lastPast = pastBuckets.at(-1);
    const firstLive = this.buckets[0];
    if (lastPast && firstLive && lastPast.start === firstLive.start) {
      firstLive.notional += lastPast.notional;
      pastBuckets.pop();
    }
    this.buckets = [...pastBuckets, ...this.buckets];

    this.coveredSince = Math.min(this.coveredSince, since);
  }

  /** Throws away data that is too old to matter any more. */
  prune(now: number): void {
    // Keep the newest price at or before the 15m cutoff:
    // it is the starting price for the 15m change.
    const priceCutoff = now - PRICE_HISTORY_MS;
    while ((this.prices[1]?.time ?? Number.POSITIVE_INFINITY) <= priceCutoff) {
      this.prices.shift();
    }

    const tradeCutoff = now - TRADE_HISTORY_MS;
    while (
      (this.buckets[0]?.start ?? Number.POSITIVE_INFINITY) <= tradeCutoff
    ) {
      this.buckets.shift();
    }

    // Forget ids older than the dedupe window. A Map keeps the order things
    // were added (oldest first), so we can stop at the first recent one.
    this.dedupeCutoff = Math.max(this.dedupeCutoff, now - DEDUPE_WINDOW_MS);
    for (const [id, time] of this.recentIds) {
      if (time > this.dedupeCutoff) break;
      this.recentIds.delete(id);
    }
  }

  /**
   * Percent change from the price `windowMs` ago to the latest price.
   * Returns null if we have not been watching for that long yet.
   */
  changePct(now: number, windowMs: number): number | null {
    const cutoff = now - windowMs;
    // Find the newest sample that is at least `windowMs` old.
    let base: PriceSample | undefined;
    for (const sample of this.prices) {
      if (sample.time > cutoff) break;
      base = sample;
    }
    if (!base || base.price <= 0 || this.latestPrice === null) return null;
    return ((this.latestPrice - base.price) / base.price) * 100;
  }

  /**
   * Total USD traded in the last `windowMs` (e.g. 5 or 15 minutes),
   * to the nearest second.
   * Returns null until we know every trade in the whole window (from live
   * data, plus history if loaded), because a partial window would show a
   * misleadingly low number.
   */
  volume(now: number, windowMs: number): number | null {
    if (now - this.coveredSince < windowMs) return null;
    const cutoff = now - windowMs;
    let total = 0;
    // Newest first, stopping at the first bucket that is too old.
    for (let i = this.buckets.length - 1; i >= 0; i--) {
      const bucket = this.buckets[i];
      if (!bucket || bucket.start <= cutoff) break;
      total += bucket.notional;
    }
    return total;
  }

  /**
   * Prices for the mini chart, oldest first: the price at each 30s step over
   * the last 15 minutes. The last point is always the latest price.
   * Steps from before we started watching are skipped, so the list is
   * shorter right after startup.
   */
  sparkline(now: number): number[] {
    const step = PRICE_HISTORY_MS / SPARKLINE_POINTS;
    const points: number[] = [];
    let index = 0;
    let current: number | null = null;

    for (let k = 1; k <= SPARKLINE_POINTS; k++) {
      const stepTime = now - PRICE_HISTORY_MS + k * step;
      // Move forward to the newest sample at or before this step.
      for (;;) {
        const sample = this.prices[index];
        if (!sample || sample.time > stepTime) break;
        current = sample.price;
        index++;
      }
      if (current !== null) points.push(current);
    }

    // Samples are stored at most once per second; use the very latest price.
    if (points.length > 0 && this.latestPrice !== null) {
      points[points.length - 1] = this.latestPrice;
    }
    return points;
  }
}
