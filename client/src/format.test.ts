import { describe, expect, it } from "vitest";
import {
  changeColor,
  EMPTY,
  formatChange,
  formatFunding,
  formatPrice,
  formatUsdCompact,
} from "./format.ts";

describe("formatPrice", () => {
  it("adds thousands separators and keeps small prices precise", () => {
    expect(formatPrice(48697)).toBe("48,697");
    expect(formatPrice(1479.4)).toBe("1,479.4");
    expect(formatPrice(0.37621)).toBe("0.37621");
    expect(formatPrice(0.000012345)).toBe("0.000012345");
  });
});

describe("formatUsdCompact", () => {
  it("shortens large dollar amounts", () => {
    expect(formatUsdCompact(1_240_000)).toBe("$1.24M");
    expect(formatUsdCompact(5_060_795_534)).toBe("$5.06B");
    expect(formatUsdCompact(950_250)).toBe("$950.25K");
    expect(formatUsdCompact(12)).toBe("$12");
  });

  it("shows a dash for unknown values", () => {
    expect(formatUsdCompact(null)).toBe(EMPTY);
  });
});

describe("formatChange", () => {
  it("adds a + sign to gains and keeps 2 decimals", () => {
    expect(formatChange(3.4211)).toBe("+3.42%");
    expect(formatChange(-0.5)).toBe("-0.50%");
  });

  it("never shows -0.00%", () => {
    expect(formatChange(-0.001)).toBe("0.00%");
    expect(formatChange(0)).toBe("0.00%");
  });

  it("shows a dash for unknown values", () => {
    expect(formatChange(null)).toBe(EMPTY);
  });
});

describe("formatFunding", () => {
  it("converts the fraction to a percent with 4 decimals", () => {
    expect(formatFunding(0.000042)).toBe("0.0042%");
    expect(formatFunding(-0.0000125)).toBe("-0.0013%");
    expect(formatFunding(-0.0000001)).toBe("0.0000%");
  });
});

describe("changeColor", () => {
  it("is green for up, red for down, grey otherwise", () => {
    expect(changeColor(1)).toBe("text-emerald-400");
    expect(changeColor(-1)).toBe("text-rose-400");
    expect(changeColor(0)).toBe("text-neutral-500");
    expect(changeColor(null)).toBe("text-neutral-500");
  });
});
