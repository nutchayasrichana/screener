import type { MarketRow } from "@screener/shared";

// Decides which rows to show and in what order: search filter, pinned rows
// on top, then the chosen sort. Pure functions, so they are easy to test.

/**
 * Any MarketRow field except the sparkline (a list of prices) can be sorted on,
 * e.g. "symbol", "change5m", "funding".
 */
export type SortKey = Exclude<keyof MarketRow, "sparkline">;
export type SortDirection = "asc" | "desc";

export interface SortState {
  key: SortKey;
  direction: SortDirection;
}

/** Default view: biggest 24h volume first. */
export const DEFAULT_SORT: SortState = { key: "volume24h", direction: "desc" };

/**
 * What happens when a column header is clicked:
 * - same column again: flip the direction
 * - new column: numbers start high-to-low (top gainers first),
 *   the symbol column starts A-to-Z
 */
export function toggleSort(current: SortState, key: SortKey): SortState {
  if (current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: key === "symbol" ? "asc" : "desc" };
}

/** Compares two rows by the sort column. Unknown (null) values always go last. */
export function compareRows(
  a: MarketRow,
  b: MarketRow,
  sort: SortState,
): number {
  const flip = sort.direction === "asc" ? 1 : -1;
  const key = sort.key;
  if (key === "symbol") return a.symbol.localeCompare(b.symbol) * flip;

  const av = a[key];
  const bv = b[key];
  if (av === null && bv === null) return 0;
  if (av === null) return 1;
  if (bv === null) return -1;
  return (av - bv) * flip;
}

export interface ArrangeOptions {
  sort: SortState;
  /** Search text typed by the user; matches part of the symbol, any case. */
  query: string;
  pinned: ReadonlySet<string>;
}

export function arrangeRows(
  rows: Iterable<MarketRow>,
  { sort, query, pinned }: ArrangeOptions,
): MarketRow[] {
  const search = query.trim().toUpperCase();
  const visible = [...rows].filter((row) =>
    row.symbol.toUpperCase().includes(search),
  );

  return visible.sort((a, b) => {
    // 1. Pinned rows first.
    const aPinned = pinned.has(a.symbol);
    const bPinned = pinned.has(b.symbol);
    if (aPinned !== bPinned) return aPinned ? -1 : 1;
    // 2. Then the chosen sort.
    // 3. If still equal, by symbol, so equal rows don't jump around on every update.
    return compareRows(a, b, sort) || a.symbol.localeCompare(b.symbol);
  });
}
