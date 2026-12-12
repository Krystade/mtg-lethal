/**
 * Where the centre menu sheet goes so the menu hexagon stays uncovered: with
 * the menu open, the hexagon turns into its close button, so a second tap on
 * it closes the menu instead of landing on whatever action sits under it.
 *
 * - "free": a bottom sheet that already clears the hexagon.
 * - "band": the sheet starts at the hexagon, which sits in the empty middle
 *   of the header line (turn info left, game clock right). Portrait.
 * - "side": the sheet sits beside the hexagon, full height. Landscape.
 * - "over": nothing fits; a plain bottom sheet with the hexagon over it.
 *
 * Heights mirror the .cmenu rules in styles.css: grip area 19, band 56, pass
 * button 48, 4 tile rows with 8px gaps, padding. Tiles shrink from 74px to 46px.
 */
export type MenuMode = "free" | "band" | "side" | "over";

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Edges {
  t: number;
  r: number;
  b: number;
  l: number;
}

export interface MenuPlacement extends Rect {
  mode: MenuMode;
}

const MAX_W = 560;
const GAP = 8;
/** Grip area plus half the header band: the hexagon's centre below the sheet top. */
const BAND_OFFSET = 19 + 28;
/** Room the header text needs either side of the hexagon. */
const SIDE_TEXT = 112;
const fixedH = (head: number) => 19 + head + 8 + 48 + 8 + 3 * 8 + 12;
const BAND_MIN = fixedH(56) + 4 * 46;
const BAND_MAX = fixedH(56) + 4 * 74;
const NAT_MAX = fixedH(30) + 4 * 74;
const SIDE_MIN_W = 280;
/** Side mode has no grip, so it needs less height than a bottom sheet. */
const SIDE_MIN_H = fixedH(30) - 19 + 4 * 46;

export function placeMenu(vw: number, vh: number, e: Edges, hex: Rect): MenuPlacement {
  const A = { l: e.l, t: e.t, r: vw - e.r, b: vh - e.b };
  const availW = Math.max(0, A.r - A.l);
  const availH = Math.max(0, A.b - A.t);
  const width = Math.min(MAX_W, availW);
  const left = A.l + (availW - width) / 2;
  const natH = Math.min(NAT_MAX, availH);
  const natTop = A.b - natH;
  const natural = { left, top: natTop, width, height: natH };

  const hexR = hex.left + hex.width;
  const hexB = hex.top + hex.height;
  const clears =
    hex.width === 0 || hexB + GAP <= natTop || hexR <= left || hex.left >= left + width;
  if (clears) return { mode: "free", ...natural };

  const cx = hex.left + hex.width / 2;
  const cy = hex.top + hex.height / 2;
  const bandTop = cy - BAND_OFFSET;
  const bandH = A.b - bandTop;
  const centred = Math.abs(cx - (left + width / 2)) <= width / 2 - SIDE_TEXT - hex.width / 2;
  if (centred && bandTop >= A.t && bandH >= BAND_MIN) {
    return { mode: "band", left, top: bandTop, width, height: Math.min(bandH, BAND_MAX) };
  }

  const roomL = hex.left - GAP - A.l;
  const roomR = A.r - hexR - GAP;
  const sideW = Math.min(MAX_W, Math.max(roomL, roomR));
  if (sideW >= SIDE_MIN_W && availH >= SIDE_MIN_H) {
    const height = Math.min(availH, NAT_MAX);
    return {
      mode: "side",
      left: roomR >= roomL ? A.r - sideW : A.l + roomL - sideW,
      top: A.b - height,
      width: sideW,
      height,
    };
  }

  return { mode: "over", ...natural };
}
