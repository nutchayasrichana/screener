import { sparklinePoints } from "./sparkline.ts";

const WIDTH = 80;
const HEIGHT = 20;

/**
 * A tiny line chart of the last 15 minutes of prices.
 * Green if the price is higher now than at the start, red if lower.
 */
export function Sparkline({ prices }: { prices: readonly number[] }) {
  const points = sparklinePoints(prices, WIDTH, HEIGHT);
  // Not enough history yet (server just started): show nothing.
  if (points === "") return null;

  const first = prices[0] ?? 0;
  const last = prices.at(-1) ?? 0;
  const color =
    last > first
      ? "stroke-emerald-400"
      : last < first
        ? "stroke-rose-400"
        : "stroke-neutral-500";

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      // Let the line go slightly outside the box so its top/bottom isn't cut off.
      overflow="visible"
      role="img"
      aria-label="Price over the last 15 minutes"
      className="inline-block"
    >
      <polyline
        points={points}
        fill="none"
        strokeWidth={1.5}
        strokeLinejoin="round"
        className={color}
      />
    </svg>
  );
}
