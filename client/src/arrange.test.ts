import type { MarketRow } from "@screener/shared";
import { describe, expect, it } from "vitest";
import {
  arrangeRows,
  compareRows,
  DEFAULT_SORT,
  type SortState,
  toggleSort,
} from "./arrange.ts";
import { parsePinned } from "./usePinned.ts";

function row(symbol: string, fields: Partial<MarketRow> = {}): MarketRow {
  return {
    symbol,
    price: 1,
    change1m: null,
    change5m: null,
    change15m: null,
    change24h: 0,
    volume5m: null,
    volume24h: 0,
    openInterest: 0,
    funding: 0,
    sparkline: [],
    ...fields,
  };
}

const symbols = (rows: MarketRow[]) => rows.map((r) => r.symbol);
const noPins = new Set<string>();

describe("toggleSort", () => {
  it("flips direction when the same column is clicked again", () => {
    expect(toggleSort(DEFAULT_SORT, "volume24h")).toEqual({
      key: "volume24h",
      direction: "asc",
    });
  });

  it("starts a new number column high-to-low, and symbol A-to-Z", () => {
    expect(toggleSort(DEFAULT_SORT, "change5m")).toEqual({
      key: "change5m",
      direction: "desc",
    });
    expect(toggleSort(DEFAULT_SORT, "symbol")).toEqual({
      key: "symbol",
      direction: "asc",
    });
  });
});

describe("compareRows", () => {
  it("puts null values last in both directions", () => {
    const a = row("A", { change5m: null });
    const b = row("B", { change5m: 1 });
    const asc: SortState = { key: "change5m", direction: "asc" };
    const desc: SortState = { key: "change5m", direction: "desc" };
    expect(compareRows(a, b, asc)).toBeGreaterThan(0);
    expect(compareRows(a, b, desc)).toBeGreaterThan(0);
  });
});

describe("arrangeRows", () => {
  const rows = [
    row("BTC", { volume24h: 300, change5m: 1 }),
    row("ETH", { volume24h: 200, change5m: 3 }),
    row("SOL", { volume24h: 100, change5m: -2 }),
  ];

  it("sorts by the chosen column and direction", () => {
    const options = { query: "", pinned: noPins };
    expect(
      symbols(arrangeRows(rows, { ...options, sort: DEFAULT_SORT })),
    ).toEqual(["BTC", "ETH", "SOL"]);
    expect(
      symbols(
        arrangeRows(rows, {
          ...options,
          sort: { key: "change5m", direction: "desc" },
        }),
      ),
    ).toEqual(["ETH", "BTC", "SOL"]);
    expect(
      symbols(
        arrangeRows(rows, {
          ...options,
          sort: { key: "symbol", direction: "desc" },
        }),
      ),
    ).toEqual(["SOL", "ETH", "BTC"]);
  });

  it("filters by search text, ignoring case and spaces", () => {
    const result = arrangeRows(rows, {
      sort: DEFAULT_SORT,
      query: " so ",
      pinned: noPins,
    });
    expect(symbols(result)).toEqual(["SOL"]);
  });

  it("keeps pinned rows on top, sorted among themselves", () => {
    const result = arrangeRows(rows, {
      sort: DEFAULT_SORT,
      query: "",
      pinned: new Set(["SOL", "ETH"]),
    });
    expect(symbols(result)).toEqual(["ETH", "SOL", "BTC"]);
  });

  it("applies search to pinned rows too", () => {
    const result = arrangeRows(rows, {
      sort: DEFAULT_SORT,
      query: "BT",
      pinned: new Set(["SOL"]),
    });
    expect(symbols(result)).toEqual(["BTC"]);
  });

  it("breaks ties by symbol so rows don't jump around", () => {
    const tied = [row("B"), row("C"), row("A")];
    const result = arrangeRows(tied, {
      sort: DEFAULT_SORT,
      query: "",
      pinned: noPins,
    });
    expect(symbols(result)).toEqual(["A", "B", "C"]);
  });
});

describe("parsePinned", () => {
  it("reads a saved list of symbols", () => {
    expect(parsePinned('["BTC","ETH"]')).toEqual(new Set(["BTC", "ETH"]));
  });

  it("returns an empty set for missing or broken data", () => {
    expect(parsePinned(null)).toEqual(new Set());
    expect(parsePinned("not json")).toEqual(new Set());
    expect(parsePinned('{"BTC":true}')).toEqual(new Set());
    expect(parsePinned('["BTC",42]')).toEqual(new Set(["BTC"]));
  });
});
