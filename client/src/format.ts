// Turns raw numbers from MarketRow into short, readable text for the table.
// All functions are pure (same input -> same output), so they are easy to test.

/** Shown when a value is not known yet (e.g. 15m change right after the server starts). */
export const EMPTY = "–";

// Intl.NumberFormat objects are created once and reused: creating them is slow.
const priceFormat = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 6,
});

const compactUsdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 48697 -> "48,697", 0.37621 -> "0.37621" */
export function formatPrice(value: number): string {
  return priceFormat.format(value);
}

/** 1240000 -> "$1.24M", 5060000000 -> "$5.06B", null -> "–" */
export function formatUsdCompact(value: number | null): string {
  return value === null ? EMPTY : compactUsdFormat.format(value);
}

/** Adds "+" to positive numbers and avoids showing "-0.00". */
function signed(value: number, decimals: number): string {
  const text = value.toFixed(decimals);
  const isZero = Number(text) === 0;
  if (isZero) return (0).toFixed(decimals);
  return value > 0 ? `+${text}` : text;
}

/** Percent change: 3.4211 -> "+3.42%", -0.5 -> "-0.50%", null -> "–" */
export function formatChange(value: number | null): string {
  return value === null ? EMPTY : `${signed(value, 2)}%`;
}

/**
 * Funding rate. The server sends a fraction (0.000042), traders read it as a percent.
 * 0.000042 -> "0.0042%", -0.0000125 -> "-0.0013%"
 */
export function formatFunding(value: number): string {
  const text = (value * 100).toFixed(4);
  return Number(text) === 0 ? "0.0000%" : `${text}%`;
}

/** Tailwind text color: green for up, red for down, grey for zero or unknown. */
export function changeColor(value: number | null): string {
  if (value === null || value === 0) return "text-neutral-500";
  return value > 0 ? "text-emerald-400" : "text-rose-400";
}
