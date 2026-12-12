import type { CSSProperties } from "react";

/**
 * Columns for a row of n chips so the rows come out even: as few rows as
 * fit `max` a row, then the chips split evenly across them (5 -> 3+2,
 * 6 -> 3+3, 7 -> 4+3), never 4+1 or 5+1.
 */
export function balancedCols(n: number, max = 4): number {
  if (n <= 0) return 1;
  const rows = Math.ceil(n / max);
  return Math.ceil(n / rows);
}

/** Style for a .chipgrid holding n chips. */
export const chipGrid = (n: number): CSSProperties =>
  ({ "--cols": String(balancedCols(n)) }) as CSSProperties;
