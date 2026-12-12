import { describe, expect, it } from "vitest";
import { balancedCols } from "./chipgrid";

const rows = (n: number) => {
  const c = balancedCols(n);
  const out: number[] = [];
  for (let left = n; left > 0; left -= c) out.push(Math.min(c, left));
  return out;
};

describe("balancedCols", () => {
  it("splits chips into rows that differ by at most one", () => {
    expect(rows(5)).toEqual([3, 2]); // turn timer, was 4+1
    expect(rows(6)).toEqual([3, 3]); // player count, was 5+1
    expect(rows(7)).toEqual([4, 3]); // dice + coin
    expect(rows(4)).toEqual([4]);
    expect(rows(2)).toEqual([2]);
    // Up to two rows (every chip row in the app), they never differ by more than one.
    for (let n = 1; n <= 8; n++) {
      const r = rows(n);
      expect(Math.max(...r) - Math.min(...r)).toBeLessThanOrEqual(1);
    }
  });
});
