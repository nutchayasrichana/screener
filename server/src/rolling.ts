// A "rolling window" for one coin: recent prices and trades kept in memory,
// used to compute 1m / 5m / 15m price change and 5m / 15m volume.
//
// "Rolling" means the window always ends at "now" and slides forward over time;
// data older than the window is thrown away (pruned).
//
// Every method takes the current time as a parameter instead of calling Date.now().
// That lets tests use fake times like 0, 60_000, 300_000.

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

  /** @param startedAt when we started watching this coin (ms). */
  constructor(private readonly startedAt: number) {}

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
   * Returns null until we have been watching for the whole window,
   * because a partial window would show a misleadingly low number.
   */
  volume(now: number, windowMs: number): number | null {
    if (now - this.startedAt < windowMs) return null;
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
