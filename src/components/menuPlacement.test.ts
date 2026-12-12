import { describe, expect, it } from "vitest";
import { placeMenu, type Rect } from "./menuPlacement";

// iPhone 13 mini home-screen app: 375x762 page, home bar 34 below; edges add 12.
const PORTRAIT = { vw: 375, vh: 762, e: { t: 12, r: 12, b: 46, l: 12 } };
// Landscape: notch 50 left/right, home bar 21 below.
const LAND = { vw: 812, vh: 375, e: { t: 12, r: 62, b: 33, l: 62 } };
const hexAt = (cx: number, cy: number): Rect => ({ left: cx - 27, top: cy - 27, width: 54, height: 54 });
const overlaps = (a: Rect, b: Rect) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

describe("placeMenu", () => {
  it("portrait, hub in the middle: the hexagon sits in the header band, sheet inside the safe area", () => {
    const p = placeMenu(PORTRAIT.vw, PORTRAIT.vh, PORTRAIT.e, hexAt(187.5, 351));
    expect(p.mode).toBe("band");
    expect(p.top).toBe(351 - 47);
    expect(p.top + p.height).toBeLessThanOrEqual(762 - 46);
    expect(p.left).toBe(12);
    expect(p.width).toBe(351);
  });

  it("landscape, hub in the middle: the sheet sits beside the hexagon without covering it", () => {
    const hex = hexAt(406, 187);
    const p = placeMenu(LAND.vw, LAND.vh, LAND.e, hex);
    expect(p.mode).toBe("side");
    expect(overlaps(p, hex)).toBe(false);
    expect(p.left).toBeGreaterThanOrEqual(62);
    expect(p.left + p.width).toBeLessThanOrEqual(812 - 62);
    expect(p.top).toBeGreaterThanOrEqual(12);
    expect(p.top + p.height).toBeLessThanOrEqual(375 - 33);
  });

  it("a hub high on the screen leaves a plain bottom sheet below it", () => {
    const hex = hexAt(187.5, 120);
    const p = placeMenu(PORTRAIT.vw, PORTRAIT.vh, PORTRAIT.e, hex);
    expect(p.mode).toBe("free");
    expect(overlaps(p, hex)).toBe(false);
    expect(p.top + p.height).toBe(762 - 46);
  });

  it("falls back to a bottom sheet when nothing clears the hexagon", () => {
    const p = placeMenu(PORTRAIT.vw, PORTRAIT.vh, PORTRAIT.e, hexAt(60, 600));
    expect(p.mode).toBe("over");
    expect(p.top + p.height).toBe(762 - 46);
  });
});
