import type { MarketRow } from "@screener/shared";
import { useEffect, useRef, useState } from "react";
import type { SortKey, SortState } from "./arrange.ts";
import {
  changeColor,
  formatChange,
  formatFunding,
  formatPrice,
  formatUsdCompact,
} from "./format.ts";
import { type FlashDirection, flashDirection } from "./marketState.ts";
import { Sparkline } from "./Sparkline.tsx";

/** How long a price flash stays visible. */
const FLASH_MS = 400;

// Each column is described once here: which MarketRow field it sorts by,
// its header label, what text to show, (optionally) a text color, and
// (optionally) a number whose changes make the cell flash green/red.
// The table below just loops over this list.
interface Column {
  key: SortKey;
  label: string;
  text: (row: MarketRow) => string;
  color?: (row: MarketRow) => string;
  flash?: (row: MarketRow) => number;
}

const COLUMNS: Column[] = [
  {
    key: "price",
    label: "Price",
    text: (r) => formatPrice(r.price),
    flash: (r) => r.price,
  },
  {
    key: "change1m",
    label: "1m",
    text: (r) => formatChange(r.change1m),
    color: (r) => changeColor(r.change1m),
  },
  {
    key: "change5m",
    label: "5m",
    text: (r) => formatChange(r.change5m),
    color: (r) => changeColor(r.change5m),
  },
  {
    key: "change15m",
    label: "15m",
    text: (r) => formatChange(r.change15m),
    color: (r) => changeColor(r.change15m),
  },
  {
    key: "change24h",
    label: "24h",
    text: (r) => formatChange(r.change24h),
    color: (r) => changeColor(r.change24h),
  },
  {
    key: "volume5m",
    label: "Vol 5m",
    text: (r) => formatUsdCompact(r.volume5m),
  },
  {
    key: "volume15m",
    label: "Vol 15m",
    text: (r) => formatUsdCompact(r.volume15m),
  },
  {
    key: "volume24h",
    label: "Vol 24h",
    text: (r) => formatUsdCompact(r.volume24h),
  },
  {
    key: "openInterest",
    label: "OI",
    text: (r) => formatUsdCompact(r.openInterest),
  },
  {
    key: "funding",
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

/** Star button that pins a row to the top of the table. */
function PinButton({
  symbol,
  isPinned,
  onToggle,
}: {
  symbol: string;
  isPinned: boolean;
  onToggle: (symbol: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(symbol)}
      // aria-label is read by screen readers, since the star itself has no words.
      aria-label={isPinned ? `Unpin ${symbol}` : `Pin ${symbol}`}
      aria-pressed={isPinned}
      className={`mr-2 cursor-pointer ${isPinned ? "text-amber-400" : "text-neutral-700 hover:text-neutral-400"}`}
    >
      {isPinned ? "★" : "☆"}
    </button>
  );
}

/** A clickable column header. Shows ▼/▲ when this column is the active sort. */
function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  align,
}: {
  label: string;
  sortKey: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
  align: "left" | "right";
}) {
  const active = sort.key === sortKey;
  const arrow = sort.direction === "desc" ? "▼" : "▲";
  return (
    <th
      // aria-sort tells screen readers how the table is sorted.
      aria-sort={
        active
          ? sort.direction === "desc"
            ? "descending"
            : "ascending"
          : undefined
      }
      className={`px-3 py-2 font-medium ${align === "left" ? "text-left" : "text-right"}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`cursor-pointer hover:text-neutral-200 ${active ? "text-neutral-200" : ""}`}
      >
        {label}
        {active && <span className="ml-1 text-[10px]">{arrow}</span>}
      </button>
    </th>
  );
}

interface MarketTableProps {
  rows: MarketRow[];
  sort: SortState;
  onSort: (key: SortKey) => void;
  pinned: ReadonlySet<string>;
  onTogglePin: (symbol: string) => void;
  /** Symbols that moved past the alert threshold; their rows are highlighted. */
  alerting: ReadonlySet<string>;
}

export function MarketTable({
  rows,
  sort,
  onSort,
  pinned,
  onTogglePin,
  alerting,
}: MarketTableProps) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead className="sticky top-0 bg-neutral-950 text-xs text-neutral-500">
        <tr className="border-b border-neutral-800">
          <SortHeader
            label="Symbol"
            sortKey="symbol"
            sort={sort}
            onSort={onSort}
            align="left"
          />
          {COLUMNS.map((col) => (
            <SortHeader
              key={col.key}
              label={col.label}
              sortKey={col.key}
              sort={sort}
              onSort={onSort}
              align="right"
            />
          ))}
          {/* The chart column can't be sorted, so it is a plain header. */}
          <th className="px-3 py-2 text-right font-medium">Last 15m</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const isAlerting = alerting.has(row.symbol);
          return (
            <tr
              key={row.symbol}
              className={`border-b border-neutral-900 ${isAlerting ? "bg-amber-400/10 hover:bg-amber-400/15" : "hover:bg-neutral-900"}`}
            >
              {/* An amber bar on the left marks alerting rows. Other rows get an
                invisible bar of the same width, so the columns don't shift. */}
              <td
                className={`border-l-2 px-3 py-1.5 font-medium text-neutral-100 ${isAlerting ? "border-amber-400" : "border-transparent"}`}
              >
                <PinButton
                  symbol={row.symbol}
                  isPinned={pinned.has(row.symbol)}
                  onToggle={onTogglePin}
                />
                {row.symbol}
              </td>
              {COLUMNS.map((col) => (
                <Cell
                  key={col.key}
                  text={col.text(row)}
                  color={col.color?.(row) ?? "text-neutral-300"}
                  flashValue={col.flash?.(row)}
                />
              ))}
              <td className="px-3 py-1 text-right">
                <Sparkline prices={row.sparkline} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
