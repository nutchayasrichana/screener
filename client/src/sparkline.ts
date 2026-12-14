// Turns a list of prices into the "points" text for an SVG <polyline>.
// Pure function, so it is easy to test.

/**
 * Scales prices to fit a width x height box. In SVG, y = 0 is the TOP,
 * so the highest price gets the smallest y.
 * Returns "" when there are fewer than 2 prices (nothing to draw).
 *
 * Example: [1, 3, 2] in a 100x10 box -> "0,10 50,0 100,5"
 */
export function sparklinePoints(
  prices: readonly number[],
  width: number,
  height: number,
): string {
  if (prices.length < 2) return "";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min;
  const stepX = width / (prices.length - 1);

  return prices
    .map((price, i) => {
      const x = i * stepX;
      // A flat line (all prices equal) is drawn through the middle.
      const y =
        range === 0 ? height / 2 : height - ((price - min) / range) * height;
      return `${round(x)},${round(y)}`;
    })
    .join(" ");
}

/** Keeps the SVG text short: 2 decimals is plenty for a tiny chart. */
function round(n: number): number {
  return Math.round(n * 100) / 100;
}
