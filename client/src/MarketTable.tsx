import type { MarketRow } from "@screener/shared";
import { useEffect, useRef, useState } from "react";
import {
  changeColor,
  formatChange,
  formatFunding,
  formatPrice,
  formatUsdCompact,
} from "./format.ts";
import { type FlashDirection, flashDirection } from "./marketState.ts";

/** How long a price flash stays visible. */
const FLASH_MS = 400;

// Each column is described once here: its header label, what text to show,
// (optionally) a text color, and (optionally) a number whose changes make the
// cell flash green/red. The table below just loops over this list.
// Keeping columns as data will make sorting easy to add in PR 6.
interface Column {
  label: string;
  text: (row: MarketRow) => string;
  color?: (row: MarketRow) => string;
  flash?: (row: MarketRow) => number;
}

const COLUMNS: Column[] = [
  { label: "Price", text: (r) => formatPrice(r.price), flash: (r) => r.price },
  {
    label: "1m",
    text: (r) => formatChange(r.change1m),
    color: (r) => changeColor(r.change1m),
  },
  {
    label: "5m",
    text: (r) => formatChange(r.change5m),
    color: (r) => changeColor(r.change5m),
  },
  {
    label: "15m",
    text: (r) => formatChange(r.change15m),
    color: (r) => changeColor(r.change15m),
  },
  {
    label: "24h",
    text: (r) => formatChange(r.change24h),
    color: (r) => changeColor(r.change24h),
  },
  { label: "Vol 5m", text: (r) => formatUsdCompact(r.volume5m) },
  { label: "Vol 24h", text: (r) => formatUsdCompact(r.volume24h) },
  { label: "OI", text: (r) => formatUsdCompact(r.openInterest) },
  {
    label: "Funding",
    text: (r) => formatFunding(r.funding),
    color: (r) => changeColor(r.funding),
  },
];

const FLASH_STYLES: Record<FlashDirection, string> = {
  up: "bg-emerald-500/25 text-emerald-300",
  down: "bg-rose-500/25 text-rose-300",
};

/**
 * One table cell. If `flashValue` is given, the cell briefly turns green when
 * the value goes up and red when it goes down.
 */
function Cell({
  text,
  color,
  flashValue,
}: {
  text: string;
  color: string;
  flashValue?: number;
}) {
  // useRef remembers the previous value between renders without causing a re-render.
  const previous = useRef(flashValue);
  const [flash, setFlash] = useState<FlashDirection | null>(null);

  useEffect(() => {
    if (flashValue === undefined || previous.current === undefined) return;
    const direction = flashDirection(previous.current, flashValue);
    previous.current = flashValue;
    if (!direction) return;
    setFlash(direction);
    const timer = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashValue]);

  // The flash color appears instantly, then fades out (transition-colors).
  const flashClass = flash
    ? FLASH_STYLES[flash]
    : `transition-colors duration-700 ${color}`;

  return (
    // tabular-nums makes every digit the same width, so numbers line up.
    <td className={`px-3 py-1.5 text-right tabular-nums ${flashClass}`}>
      {text}
    </td>
  );
}

export function MarketTable({ rows }: { rows: MarketRow[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead className="sticky top-0 bg-neutral-950 text-xs text-neutral-500">
        <tr className="border-b border-neutral-800">
          <th className="px-3 py-2 text-left font-medium">Symbol</th>
          {COLUMNS.map((col) => (
            <th key={col.label} className="px-3 py-2 text-right font-medium">
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.symbol}
            className="border-b border-neutral-900 hover:bg-neutral-900"
          >
            <td className="px-3 py-1.5 font-medium text-neutral-100">
              {row.symbol}
            </td>
            {COLUMNS.map((col) => (
              <Cell
                key={col.label}
                text={col.text(row)}
                color={col.color?.(row) ?? "text-neutral-300"}
                flashValue={col.flash?.(row)}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
