import type { MarketRow } from "@screener/shared";
import {
  changeColor,
  formatChange,
  formatFunding,
  formatPrice,
  formatUsdCompact,
} from "./format.ts";

// Each column is described once here: its header label, what text to show,
// and (optionally) a text color. The table below just loops over this list.
// Keeping columns as data will make sorting easy to add in PR 6.
interface Column {
  label: string;
  text: (row: MarketRow) => string;
  color?: (row: MarketRow) => string;
}

const COLUMNS: Column[] = [
  { label: "Price", text: (r) => formatPrice(r.price) },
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
              // tabular-nums makes every digit the same width, so numbers line up.
              <td
                key={col.label}
                className={`px-3 py-1.5 text-right tabular-nums ${col.color?.(row) ?? "text-neutral-300"}`}
              >
                {col.text(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
