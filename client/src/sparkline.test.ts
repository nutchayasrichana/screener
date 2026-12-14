import { describe, expect, it } from "vitest";
import { sparklinePoints } from "./sparkline.ts";

describe("sparklinePoints", () => {
  it("scales prices into the box, highest price at the top", () => {
    expect(sparklinePoints([1, 3, 2], 100, 10)).toBe("0,10 50,0 100,5");
  });

  it("draws a flat line through the middle when prices don't change", () => {
    expect(sparklinePoints([5, 5, 5], 100, 10)).toBe("0,5 50,5 100,5");
  });

  it("returns nothing when there are fewer than 2 prices", () => {
    expect(sparklinePoints([], 100, 10)).toBe("");
    expect(sparklinePoints([42], 100, 10)).toBe("");
  });

  it("rounds coordinates to 2 decimals", () => {
    expect(sparklinePoints([0, 1, 2, 3], 10, 3)).toBe("0,3 3.33,2 6.67,1 10,0");
  });
});
