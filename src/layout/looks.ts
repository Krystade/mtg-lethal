import {
  PLAYER_COLORS,
  contrastRatio,
  oklchOf,
  hueDirection,
  mix,
  mixOklab,
  rotateHue,
  shift,
  textOn,
} from "./colors";

/**
 * A tile look is a hue crossed with a style.
 *
 * Everything is pure CSS — no images — so looks cost nothing to store, work
 * offline, and render at any tile rotation. Styles are one rule set each,
 * driven by custom properties, so six hues do not mean six copies.
 *
 * The rule that keeps the life total readable: contrast is decided from the
 * hue's flat `base`, never from rendered pixels, and every colour a style
 * paints stays close enough to that base for the choice to hold. looks.test.ts
 * asserts this across the whole catalogue.
 */

export interface Hue {
  id: string;
  name: string;
  base: string;
}

export interface LookStyle {
  id: string;
  name: string;
  animated: boolean;
  /** How many decorative layers the tile renders for this style. */
  layers: number;
  /**
   * The layers have an up and a down, so they turn with the seat. Only these
   * styles pay for the extra rotated container; everything else is a
   * background with no orientation.
   */
  directional?: boolean;
  /**
   * The layers carry a hole over the life total (see numberHole): LookLayers
   * measures the number and the style's CSS masks every layer clear there.
   * Only such a style may paint flashColours.
   */
  numberHole?: boolean;
}

export const HUES: Hue[] = [
  { id: "gold", name: "Gold", base: PLAYER_COLORS[0] },
  { id: "blue", name: "Blue", base: PLAYER_COLORS[1] },
  { id: "magenta", name: "Magenta", base: PLAYER_COLORS[2] },
  { id: "red", name: "Red", base: PLAYER_COLORS[3] },
  { id: "green", name: "Green", base: PLAYER_COLORS[4] },
  { id: "purple", name: "Purple", base: PLAYER_COLORS[5] },
];

// `solid` must stay first: it is the default, and defaultLookFor indexes it.
export const LOOK_STYLES: LookStyle[] = [
  { id: "solid", name: "Solid", animated: false, layers: 0 },
  { id: "fade", name: "Fade", animated: false, layers: 0 },
  { id: "stripe", name: "Stripes", animated: false, layers: 0 },
  { id: "lava", name: "Lava", animated: true, layers: 3 },
  { id: "tide", name: "Tide", animated: true, layers: 2 },
  { id: "pulse", name: "Pulse", animated: true, layers: 2 },
  // Smoke and Marble: the noise, and a layer for the second colour's wisps or veins.
  { id: "smoke", name: "Smoke", animated: true, layers: 2 },
  { id: "glitter", name: "Glitter", animated: true, layers: 4, numberHole: true },
  { id: "hearts", name: "Hearts", animated: true, layers: 7, directional: true },
  { id: "foil", name: "Foil", animated: true, layers: 1 },
  { id: "fissure", name: "Fissure", animated: true, layers: 3 },
  // Directional: a bolt comes down from the top of its owner's view.
  { id: "lightning", name: "Lightning", animated: true, layers: 3, directional: true },
  { id: "radiance", name: "Radiance", animated: true, layers: 2 },
  // Directional: a tear runs along the owner's lines of text, like a bad
  // scanline. Unturned, on a side seat it tore across the number instead.
  { id: "glitch", name: "Glitch", animated: true, layers: 4, directional: true },
  { id: "tartan", name: "Tartan", animated: false, layers: 0 },
  { id: "stained", name: "Stained glass", animated: true, layers: 2 },
  { id: "halftone", name: "Halftone", animated: false, layers: 0 },
  // Embers rise off a fire at the owner's edge (directional), one layer per
  // ember. They are fire, too bright for the number, so the layers carry a
  // hole (numberHole) that dims them behind it.
  { id: "embers", name: "Embers", animated: true, layers: 36, directional: true, numberHole: true },
  // Three night skies hung in the owner's frame (directional). All their light
  // is clamped, so they need no hole. `aurora` is the curtains: the id is older
  // than the redo, and saved looks keep it.
  { id: "aurora", name: "Aurora", animated: true, layers: 4, directional: true },
  { id: "borealis", name: "Borealis", animated: true, layers: 4, directional: true },
  { id: "ribbons", name: "Ribbons", animated: true, layers: 5, directional: true },
];

/** How the picker groups the styles. Every style sits in exactly one group (tested). */
export const STYLE_GROUPS: readonly { name: string; ids: readonly string[] }[] = [
  { name: "Still", ids: ["solid", "fade", "stripe", "tartan", "halftone"] },
  {
    name: "Soft motion",
    ids: ["lava", "tide", "pulse", "smoke", "stained", "aurora", "borealis", "ribbons"],
  },
  {
    name: "Effects",
    ids: ["glitter", "hearts", "foil", "fissure", "lightning", "radiance", "glitch", "embers"],
  },
];

/**
 * How far each style's darkest and lightest paint reaches for. These are
 * ambitions, not guarantees — `within` pulls them back until the life total
 * still clears 3:1 against them.
 */
const LO = -0.34;
const HI = 0.3;

/** WCAG large-text minimum, with a hair of margin. The life total is huge. */
const MIN_CONTRAST = 3.05;

/**
 * Shifts `base` by `t`, backing off until the result still clears MIN_CONTRAST
 * against the ink chosen for that base.
 *
 * The band cannot be symmetric. A dark hue takes white text, so lightening a
 * layer spends contrast while darkening it gains contrast; for a light hue it
 * is the other way round. Clamping per direction is what lets every hue keep
 * as much depth as it can afford rather than every hue being limited by the
 * worst one.
 */
/**
 * Pulls `candidate` toward the ink colour until it clears MIN_CONTRAST against
 * it. Used when a highlight comes from a *different* colour than the base, so
 * the clamp has to be applied against the base's ink rather than its own.
 */
function withinInk(candidate: string, base: string): string {
  const ink = textOn(base);
  let c = candidate;
  for (let i = 0; i < 24; i++) {
    if (contrastRatio(ink, c) >= MIN_CONTRAST) return c;
    c = shift(c, ink === "#ffffff" ? -0.08 : 0.08);
  }
  return base;
}

function within(base: string, t: number): string {
  const ink = textOn(base);
  let amount = t;
  for (let i = 0; i < 24 && Math.abs(amount) > 0.005; i++) {
    const candidate = shift(base, amount);
    if (contrastRatio(ink, candidate) >= MIN_CONTRAST) return candidate;
    amount *= 0.85;
  }
  return base;
}

export interface ResolvedLook {
  id: string;
  hueId: string;
  /** The raw colour tokens, e.g. ["blue"] or ["#aabbcc", "green"]. */
  colourSpec: string[];
  /** How much of the second colour reaches the highlight, 0..1. 1 with none. */
  mix: number;
  styleId: string;
  name: string;
  /** The flat colour contrast is decided from. */
  base: string;
  /** Custom properties the style's CSS reads. */
  vars: Record<string, string>;
  animated: boolean;
  layers: number;
  /** The layers turn with the seat (see LookStyle.directional). */
  directional: boolean;
  /** The layers are masked clear over the life total (LookStyle.numberHole). */
  numberHole: boolean;
  /** Every colour this look paints where the life total can sit, for the contrast test. */
  paintedColours: string[];
  /**
   * Colours painted ONLY in layers masked clear over the life total, so they
   * are exempt from the contrast clamp. Empty unless numberHole.
   */
  flashColours: string[];
}

/**
 * A fractal-noise field baked into an SVG data URI.
 *
 * The noise is generated once into an image rather than living as a live
 * filter on the tile: a live feTurbulence recomputes every frame, which is
 * what made an earlier attempt boil in place instead of drifting. As an image
 * it is rasterised once and then simply moved, and six tiles cannot collide
 * over duplicate filter ids.
 */
function noiseDataUri(colour: string, frequency: number, octaves: number, seed: number, cut: number): string {
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(colour.replace("#", "").slice(i - 1, i + 1), 16) / 255,
  );
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='520' height='520'>` +
    `<filter id='n' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='${octaves}' seed='${seed}'/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 ${r.toFixed(3)} 0 0 0 0 ${g.toFixed(3)} 0 0 0 0 ${b.toFixed(3)} 0 0 0 ${-cut} ${cut.toFixed(2)}'/>` +
    `</filter><rect width='520' height='520' filter='url(#n)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** An SVG document as a CSS url() value. */
function svgUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** A colour's channels as 0..1, written for an feColorMatrix. */
function channels(colour: string): string[] {
  return [1, 3, 5].map((i) =>
    (parseInt(colour.replace("#", "").slice(i - 1, i + 1), 16) / 255).toFixed(3),
  );
}

/**
 * A small seeded generator, so every baked pattern is the same on every device
 * and every render -- a sparkle that moved between renders would flicker.
 */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Travels from `from` toward `toward` in OKLab as far as the life total still
 * clears MIN_CONTRAST against the base's ink, and returns where it stopped.
 *
 * This is how a style asks for "as bright a glint as this seat can afford":
 * on a dark-ink hue it reaches nearly white, on a white-ink hue it stops at
 * the last colour the white number still reads against.
 */
export function reachToward(from: string, toward: string, base: string): string {
  const ink = textOn(base);
  const ok = (c: string) => contrastRatio(ink, c) >= MIN_CONTRAST;
  if (!ok(from)) return withinInk(from, base);
  const end = mixOklab(from, toward, 1);
  if (ok(end)) return end;
  let good = 0;
  let bad = 1;
  for (let i = 0; i < 16; i++) {
    const t = (good + bad) / 2;
    if (ok(mixOklab(from, toward, t))) good = t;
    else bad = t;
  }
  return mixOklab(from, toward, good);
}

/**
 * Glitter's paint, in two groups with two different promises.
 *
 * `field` is the bed of facets scattered over the whole tile, the ground
 * behind the life total included, so every colour in it (and the sheen's two
 * ends) is held inside the contrast clamp like any other painted colour. On a
 * white-ink hue the ground deepens first, which only gains contrast, so a
 * facet the seat can afford still shows lighter than its bed.
 *
 * `flash` is the bright flecks and star glints: white, a pale tint of the hue
 * and two iridescent neighbours either side of it on the wheel. These are
 * what make it glitter rather than grain, and on most hues they are far too
 * bright to sit behind a white number. So they are painted only in the
 * masked layers, which are fully transparent over the number (NUMBER_HOLE_CLEAR),
 * and never under it.
 */
export function glitterInks(
  base: string,
  lo: string,
  hi: string,
): { ground: string; sheenLo: string; sheenHi: string; field: string[]; flash: string[] } {
  const whiteInk = textOn(base) === "#ffffff";
  const ground = whiteInk ? shift(base, -0.2) : base;
  // The brightest facet the seat can afford, and a hue-shifted one beside it:
  // a little iridescence in the bed too, not only in the flashes.
  const light = reachToward(mixOklab(ground, hi, 0.5), "#ffffff", base);
  const tint = withinInk(rotateHue(mixOklab(ground, light, 0.7), 14, 0.05), base);
  const mid = mixOklab(ground, light, 0.5);
  // A shadow facet, kept close to the ground and in the hue: black-brown
  // specks were what made the first version read as dirt.
  const shade = mixOklab(ground, reachToward(ground, mixOklab(lo, "#000000", 0.2), base), 0.35);
  // The sheen runs along the black-white axis from the ground, so every
  // channel moves the same way and the gradient between its ends stays as
  // legible as its ends.
  const sheenHi = mixOklab(ground, reachToward(ground, "#ffffff", base), 0.6);
  const sheenLo = whiteInk ? shift(ground, -0.1) : mixOklab(ground, reachToward(ground, "#000000", base), 0.5);
  const flash = [
    "#ffffff",
    mixOklab(hi, "#ffffff", 0.62),
    mixOklab(rotateHue(hi, 48, 0.25), "#ffffff", 0.5),
    mixOklab(rotateHue(hi, -56, 0.25), "#ffffff", 0.5),
  ];
  // Weighted by repetition: mostly light-catching facets, few in shadow.
  return { ground, sheenLo, sheenHi, field: [shade, mid, mid, light, light, light, tint], flash };
}

/**
 * How much of the number hole's ellipse is fully clear. The masked layers are
 * transparent out to this fraction of the hole's outer radius and only then
 * fade in; numberHole() sizes the clear part to contain the life total's box.
 */
export const NUMBER_HOLE_CLEAR = 0.8;

/**
 * Where the masked layers' hole goes, in px within the layer: centred on the
 * life total's laid-out text box (screen space, so a seat's rotation is
 * already in it), with a clear ellipse that circumscribes that box plus
 * `pad` -- an ellipse through the box's corners has semi-axes sqrt(2) times
 * the half-sides -- and an outer fade ring beyond it.
 */
export function numberHole(
  layer: { left: number; top: number },
  text: { left: number; top: number; width: number; height: number },
  pad: number,
): { x: number; y: number; rx: number; ry: number } {
  const clear = (half: number) => (half + pad) * Math.SQRT2;
  return {
    x: text.left + text.width / 2 - layer.left,
    y: text.top + text.height / 2 - layer.top,
    rx: clear(text.width / 2) / NUMBER_HOLE_CLEAR,
    ry: clear(text.height / 2) / NUMBER_HOLE_CLEAR,
  };
}

/**
 * Fine grain thresholded hard, so it reads as specks rather than a cloud.
 *
 * Alpha is a steep ramp on the noise value: everything under `cut` is
 * transparent and the few pixels above it are solid, which is the difference
 * between glitter and dust. The colour space is pinned to sRGB so the speck
 * is painted in exactly the colour the contrast test checked, not a lighter
 * linear-light reading of it. stitchTiles makes the tile repeat seamlessly.
 */
export function grainDataUri(
  colour: string,
  cut: number,
  seed: number,
  size = 180,
  /** Lower frequency and a gentle ramp turn specks into soft mottling. */
  { frequency = 0.9, octaves = 1, k = 30 } = {},
): string {
  const [r, g, b] = channels(colour);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>` +
    `<filter id='g' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='${octaves}' seed='${seed}' stitchTiles='stitch'/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${k} 0 0 0 ${(-k * cut).toFixed(2)}'/>` +
    `</filter><rect width='${size}' height='${size}' filter='url(#g)'/></svg>`;
  return svgUrl(svg);
}

/** A four-point star centred on (x, y): four concave curves through the middle. */
function starPath(x: number, y: number, r: number): string {
  const p = (n: number) => n.toFixed(1);
  return (
    `M${p(x)} ${p(y - r)}Q${p(x)} ${p(y)} ${p(x + r)} ${p(y)}` +
    `Q${p(x)} ${p(y)} ${p(x)} ${p(y + r)}Q${p(x)} ${p(y)} ${p(x - r)} ${p(y)}` +
    `Q${p(x)} ${p(y)} ${p(x)} ${p(y - r)}Z`
  );
}

/**
 * A tile of glitter facets: small flat squares, each turned to its own angle
 * and cut in a colour drawn from `colours`, the way flakes of craft glitter
 * lie at random and each catches the light differently.
 *
 * `r` is a facet's half-diagonal, skewed toward the small end so most flakes
 * are fine and a few are chunky. Every facet sits wholly inside the tile, so
 * the repeat cuts none in half. Tiles at prime sizes repeat on a long common
 * period, so the eye never finds the grid.
 */
export function facetDataUri(
  size: number,
  seed: number,
  count: number,
  colours: string[],
  rMin: number,
  rMax: number,
): string {
  const key = [size, seed, count, rMin, rMax, ...colours].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const rand = seeded(seed);
  const p = (n: number) => n.toFixed(2);
  let body = "";
  for (let i = 0; i < count; i++) {
    const r = rMin + (rMax - rMin) * rand() ** 2;
    const a = rand() * (Math.PI / 2);
    const x = r + 0.5 + rand() * (size - 2 * r - 1);
    const y = r + 0.5 + rand() * (size - 2 * r - 1);
    const fill = colours[Math.floor(rand() * colours.length)];
    const pts = [0, 1, 2, 3]
      .map((k) => `${p(x + r * Math.cos(a + (k * Math.PI) / 2))} ${p(y + r * Math.sin(a + (k * Math.PI) / 2))}`)
      .join(" ");
    body += `<polygon points='${pts}' fill='${fill}'/>`;
  }
  return bake(key, svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`));
}

/**
 * Baked glitter tiles by their inputs. Every tile render resolves its look,
 * and a facet tile is hundreds of polygons, so each is built once per colour
 * set. Bounded: a colour wheel can mint any number of colour sets.
 */
const baked = new Map<string, string>();
function bake(key: string, uri: string): string {
  if (baked.size >= 96) baked.clear();
  baked.set(key, uri);
  return uri;
}

/**
 * A sparse tile of star glints: a soft halo, a long four-point star, a short
 * one turned 45 degrees across it, and a white core -- the flare a facet
 * throws when it catches the light square on. Kept inside the tile.
 */
export function glintDataUri(size: number, seed: number, stars: number, colour: string): string {
  const rand = seeded(seed);
  let body =
    `<defs><radialGradient id='h'><stop offset='0' stop-color='${colour}' stop-opacity='0.5'/>` +
    `<stop offset='1' stop-color='${colour}' stop-opacity='0'/></radialGradient></defs>`;
  for (let i = 0; i < stars; i++) {
    const r = 4.5 + rand() * 4;
    const x = r + 1 + rand() * (size - 2 * r - 2);
    const y = r + 1 + rand() * (size - 2 * r - 2);
    const f = (n: number) => n.toFixed(1);
    body +=
      `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r * 0.8)}' fill='url(#h)'/>` +
      `<path d='${starPath(x, y, r)}' fill='${colour}'/>` +
      `<path d='${starPath(x, y, r * 0.45)}' fill='${colour}' transform='rotate(45 ${f(x)} ${f(y)})'/>` +
      `<circle cx='${f(x)}' cy='${f(y)}' r='0.9' fill='#ffffff'/>`;
  }
  return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`);
}

/** How see-through a heart is. Baked into the fill so opacity stays free to fade it. */
export const HEART_ALPHA = 0.4;

/**
 * A style's accent: a light colour where the seat can afford one that reads
 * against its base, the shadow where it cannot. Blue and green sit so close
 * to the lightest the white number allows that a light heart or ray would be
 * invisible on them; a deep one still reads.
 */
export function accentFor(base: string, lo: string, hi: string): string {
  const light = reachToward(hi, "#ffffff", base);
  return contrastRatio(light, base) >= 1.3 ? light : lo;
}

/** The heart's colour (see accentFor). */
export const heartInk = accentFor;

/** How see-through a second-colour heart is (see build). */
export const SECOND_HEART_ALPHA = 0.75;

/** One heart, see-through, as a data URI every heart on the tile shares. */
export function heartDataUri(colour: string, alpha = HEART_ALPHA): string {
  return svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='29' viewBox='0 0 32 29'>` +
      `<path d='M16 28.5C6 21 0 15.5 0 8.6 0 3.8 3.7 0 8.4 0c3.1 0 5.9 1.7 7.6 4.3C17.7 1.7 20.5 0 23.6 0 28.3 0 32 3.8 32 8.6 32 15.5 26 21 16 28.5Z' ` +
      `fill='${colour}' fill-opacity='${alpha}'/></svg>`,
  );
}

/**
 * Styles that paint a feature of their own in the second colour. Elsewhere
 * the second colour only reaches lo and hi; on these, lo and hi sit too close
 * to the base for that to show, so the colour gets its own wisps, veins,
 * sparkles, hearts, etch or tear slices.
 */
export const SECOND_FEATURE = new Set(["smoke", "glitter", "hearts", "foil", "glitch", "aurora", "borealis", "ribbons"]);

/**
 * The second colour as itself, held inside the clamp. Its hue is kept (only
 * its lightness gives way), and the mix walks it in from the base, so mix 0
 * paints the feature in the base colour, i.e. the single-colour look.
 */
export function secondInk(base: string, second: string, mixAmount: number): string {
  return withinInk(mixOklab(base, second, mixAmount), base);
}

/**
 * Smoke's wisps: soft ribbons along the middle contour of a stretched noise
 * field (Marble's vein method with a wide, soft peak), so they read as
 * strands of a second smoke rather than a tint or patches.
 */
export const WISP_TABLE = "0 0 0 0 0 0 0 0 0 0 0.12 0.4 0.75 0.95 1 0.95 0.75 0.4 0.12 0 0 0 0 0 0 0 0 0 0 0 0";
export function wispDataUri(colour: string, seed: number): string {
  const [r, g, b] = channels(colour);
  return svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='520' height='520'>` +
      `<filter id='w' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>` +
      `<feTurbulence type='fractalNoise' baseFrequency='0.004 0.026' numOctaves='3' seed='${seed}'/>` +
      `<feColorMatrix type='matrix' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0'/>` +
      `<feComponentTransfer><feFuncA type='table' tableValues='${WISP_TABLE}'/></feComponentTransfer>` +
      `</filter><rect width='520' height='520' filter='url(#w)'/></svg>`,
  );
}

/**
 * How far an etch line stands off its base, as a contrast ratio. Foil's etch
 * used to be a fixed 12% wash of lo and hi, which read on gold and red and
 * vanished on blue, where neither has room to move under a white number.
 */
export const ETCH_CONTRAST = 1.22;

/** Walks from `base` toward `end` until it stands `target` off the base, or reaches `end`. */
function standOff(base: string, end: string, target: number): string {
  if (contrastRatio(base, end) <= target) return end;
  let good = 1;
  let bad = 0;
  for (let i = 0; i < 16; i++) {
    const t = (good + bad) / 2;
    if (contrastRatio(base, mixOklab(base, end, t)) >= target) good = t;
    else bad = t;
  }
  return mixOklab(base, end, good);
}

/**
 * Foil's two etch lines, opaque, each standing ETCH_CONTRAST off the base.
 * The deep line darkens as far as the seat allows; the light one lightens,
 * and where the seat cannot lighten enough (blue, green) it becomes a second,
 * fainter deep line instead, so every seat's etch reads about the same.
 */
export function foilEtch(base: string, lo: string, hi: string): { deep: string; light: string } {
  const deepEnd = reachToward(lo, "#000000", base);
  const lightEnd = reachToward(hi, "#ffffff", base);
  const deep = withinInk(standOff(base, deepEnd, ETCH_CONTRAST), base);
  const light =
    contrastRatio(base, lightEnd) >= ETCH_CONTRAST
      ? withinInk(standOff(base, lightEnd, ETCH_CONTRAST), base)
      : withinInk(standOff(base, deepEnd, Math.sqrt(ETCH_CONTRAST)), base);
  return { deep, light };
}

/**
 * Glitch's paint: the two ghosts of an RGB split (the base pulled toward red
 * and toward cyan) and the dark of its scanlines, all inside the clamp, since
 * a tear can cross the life total.
 */
export function glitchInks(base: string, lo: string): { red: string; cyan: string; scan: string } {
  return {
    red: withinInk(mixOklab(base, "#ff1f4b", 0.7), base),
    cyan: withinInk(mixOklab(base, "#1fe5ff", 0.7), base),
    scan: withinInk(mixOklab(base, reachToward(lo, "#000000", base), 0.7), base),
  };
}

type Pt = [number, number];

/** A stroked path at one relative width, for drawing a network in width tiers. */
export interface Tier {
  d: string;
  w: number;
}

const pt = ([x, y]: Pt) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const polyline = (pts: Pt[]) => "M" + pts.map(pt).join("L");
const strokes = (tiers: Tier[], colour: string, width: number) =>
  tiers.map((t) => `<path d='${t.d}' stroke='${colour}' stroke-width='${(t.w * width).toFixed(2)}'/>`).join("");

/** Fissure's break lives in a square of this many units, cropped to the tile. */
const CRACK_BOX = 400;

/**
 * Struck frost: radials out of a point off to one side, one of them dead
 * straight, and rings stepping across between neighbouring radials, each step
 * bent once at a sharp angle. The cracks close off large panes, returned too
 * so each can take a faintly different tone.
 *
 * Width tiers: 0 is the inner radials; the outer radials and inner rings are
 * finer, the outer rings finer still. About a third of the ring steps past
 * the first are left out, so neighbouring panes there read as one larger
 * plate. Seeded, so every device draws the same break.
 */
export function shatter(seed: number): { tiers: Tier[]; shards: { at: Pt[]; tone: number }[] } {
  const rand = seeded(seed);
  const B = CRACK_BOX;
  const c: Pt = [B * 0.6, B * 0.3];
  const N = 9;
  const radii = [0, 56, 120, 220, 360, 520];
  const straightAt = 2.2;
  const tiers = ["", "", ""];
  const seg = (a: Pt, b: Pt, tier: number) => (tiers[tier] += `M${pt(a)}L${pt(b)}`);
  const angles = Array.from({ length: N }, (_, i) => ((i + 0.3 + rand() * 0.4) / N) * Math.PI * 2);
  const off = (a: number) => Math.abs(Math.atan2(Math.sin(a - straightAt), Math.cos(a - straightAt)));
  const straight = angles.reduce((best, a, i) => (off(a) < off(angles[best]) ? i : best), 0);
  angles[straight] = straightAt;
  // P[i][k]: where radial i meets ring k. A radial kinks a little at each ring.
  const P: Pt[][] = angles.map((a0, i) =>
    radii.map((r, k) => {
      const a = a0 + (k === 0 || i === straight ? 0 : (rand() - 0.5) * 0.14);
      const rr = r * (0.82 + rand() * 0.36);
      return [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr] as Pt;
    }),
  );
  const shards: { at: Pt[]; tone: number }[] = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    for (let k = 1; k < radii.length; k++) seg(P[i][k - 1], P[i][k], k < 3 ? 0 : 1);
    let tone = 0;
    let inner: Pt | null = null;
    let innerMissing = false;
    for (let k = 1; k < radii.length; k++) {
      const a = P[i][k];
      const b = P[j][k];
      // The bend, pulled toward the impact: rings are stepped, never arcs.
      const m: Pt = [
        (a[0] + b[0]) / 2 + (c[0] - (a[0] + b[0]) / 2) * (0.04 + rand() * 0.1),
        (a[1] + b[1]) / 2 + (c[1] - (a[1] + b[1]) / 2) * (0.04 + rand() * 0.1),
      ];
      const missing = k > 1 && rand() < 0.35;
      if (!missing) {
        seg(a, m, k < 3 ? 1 : 2);
        seg(m, b, k < 3 ? 1 : 2);
      }
      // Past a missing step the pane is the same plate as the one inside it.
      if (!innerMissing) tone = Math.floor(rand() * 3);
      shards.push({ at: [P[i][k - 1], a, m, b, P[j][k - 1], ...(inner ? [inner] : [])], tone });
      inner = m;
      innerMissing = missing;
    }
  }
  return { tiers: [1, 0.6, 0.34].map((w, i) => ({ d: tiers[i], w })), shards };
}

const SHATTER = shatter(11);

/** Fissure's colours, every one inside the contrast clamp. */
export interface FissureInks {
  /** The frost: the seat's colour, a small step toward stone. */
  ground: string;
  /** The shadow along one side of every seam: the ground in shade, never black. */
  gap: string;
  /** The lit hairline along the other side. */
  lip: string;
  /** The light that crosses the tile. */
  glint: string;
  /** Panes tilt: a shadowed one, a darker one, one catching a little light. */
  tones: string[];
}

export function fissureInks(base: string, lo: string, hi: string): FissureInks {
  const ground = withinInk(mixOklab(base, stoneFor(base), 0.12), base);
  const glint = reachToward(ground, "#ffffff", base);
  return {
    ground,
    gap: withinInk(mixOklab(mixOklab(ground, lo, 0.5), "#000000", 0.2), base),
    lip: mixOklab(ground, reachToward(ground, mixOklab(hi, "#ffffff", 0.4), base), 0.65),
    glint,
    tones: [
      withinInk(mixOklab(ground, lo, 0.3), base),
      withinInk(mixOklab(ground, "#000000", 0.08), base),
      mixOklab(ground, glint, 0.18),
    ],
  };
}

/**
 * Fissure's two images. `cracks`: the panes in their tones, each seam a lit
 * hairline nudged to one side and a shadow nudged to the other, with nothing
 * drawn in the seam itself, so there is no dark gap. `path`: every seam as a
 * wide stroke, the mask that lets the travelling light show only on pane edges.
 */
export function fissureDataUris(inks: FissureInks): { cracks: string; path: string } {
  const key = ["fissure", inks.gap, inks.lip, ...inks.tones].join("|");
  const hit = baked.get(key);
  if (hit) return JSON.parse(hit);
  const B = CRACK_BOX;
  const head = `<svg xmlns='http://www.w3.org/2000/svg' width='${B}' height='${B}' viewBox='0 0 ${B} ${B}'>`;
  const g = `fill='none' stroke-linecap='round' stroke-linejoin='round'`;
  const { tiers, shards } = SHATTER;
  const slabs = shards
    .map((s) => `<path d='${polyline(s.at)}Z' fill='${inks.tones[s.tone]}' fill-opacity='0.55'/>`)
    .join("");
  const cracks =
    head +
    slabs +
    `<g ${g}><g transform='translate(0.7 0.7)' stroke-opacity='0.7'>${strokes(tiers, inks.lip, 1.1)}</g>` +
    `<g transform='translate(-0.5 -0.5)' stroke-opacity='0.45'>${strokes(tiers, inks.gap, 1.1)}</g></g></svg>`;
  const path = head + `<g ${g}>${strokes(tiers, "#000", 2.6)}</g></svg>`;
  const art = { cracks: svgUrl(cracks), path: svgUrl(path) };
  bake(key, JSON.stringify(art));
  return art;
}

/** Lightning's bolts live in a box this many units wide and tall, cropped to the tile. */
const BOLT_W = 400;
const BOLT_H = 300;

/**
 * A jagged line by midpoint displacement: every pass splits each segment and
 * kicks the new midpoint sideways in proportion to the segment's length, so
 * the zigzag is self-similar -- big kinks along the run, small ones within.
 */
function jag(a: Pt, b: Pt, depth: number, rough: number, rand: () => number): Pt[] {
  let pts: Pt[] = [a, b];
  for (let d = 0; d < depth; d++) {
    const next: Pt[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const k = (rand() - 0.5) * rough;
      next.push([(x0 + x1) / 2 - (y1 - y0) * k, (y0 + y1) / 2 + (x1 - x0) * k], pts[i]);
    }
    pts = next;
  }
  return pts;
}

/**
 * One bolt: a jagged trunk from `from` to `to`, forking into branches that
 * peel off at a slant and die out, and twigs off those. Width tiers: trunk,
 * branch, twig.
 */
export function boltNetwork(seed: number, from: Pt, to: Pt, branches: number): Tier[] {
  const rand = seeded(seed);
  const tiers = ["", "", ""];
  const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const trunk = jag(from, to, 6, 0.5, rand);
  tiers[0] += polyline(trunk);
  const fork = (pts: Pt[], tier: number, count: number, reach: number) => {
    for (let i = 0; i < count; i++) {
      const at = Math.floor(pts.length * (0.12 + rand() * 0.62));
      const [x, y] = pts[at];
      const [px, py] = pts[Math.min(pts.length - 1, at + 6)];
      const a = Math.atan2(py - y, px - x) + (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.5);
      const len = reach * (0.5 + rand() * 0.6);
      const twig = jag([x, y], [x + Math.cos(a) * len, y + Math.sin(a) * len], 5, 0.6, rand);
      tiers[tier] += polyline(twig);
      if (tier === 1) fork(twig, 2, 1 + Math.floor(rand() * 2), len * 0.45);
    }
  };
  fork(trunk, 1, branches, L * 0.34);
  return [1, 0.55, 0.3].map((w, i) => ({ d: tiers[i], w }));
}

/**
 * Four bolts, top to bottom of the box, each starting near the middle so the
 * cloud it lights fits inside the box. A seat shows two of them (CSS picks
 * which, and mirrors some), so neighbours do not strike the same shape.
 */
const BOLTS: { from: Pt; net: Tier[] }[] = (
  [
    [[190, -6], [245, 320]],
    [[230, -6], [150, 305]],
    [[165, -6], [230, 315]],
    [[250, -6], [175, 310]],
  ] as [Pt, Pt][]
).map(([from, to], i) => ({ from, net: boltNetwork(31 + i * 7, from, to, 7) }));

/**
 * One bolt baked whole: the cloud it lights (a soft ellipse round where it
 * leaves the cloud, kept inside the box so it never shows an edge), a wide
 * halo blurred inside the SVG -- rasterised once, never a live filter -- a
 * stroke in the glow colour, and a hot core. Only its opacity moves.
 */
export function boltDataUri(i: number, core: string, glow: string): string {
  const key = ["bolt", i, core, glow].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const { from, net } = BOLTS[i];
  const g = `fill='none' stroke-linecap='round' stroke-linejoin='round'`;
  return bake(
    key,
    svgUrl(
      `<svg xmlns='http://www.w3.org/2000/svg' width='${BOLT_W}' height='${BOLT_H}' viewBox='0 0 ${BOLT_W} ${BOLT_H}'>` +
        `<defs><radialGradient id='s'><stop offset='0' stop-color='${glow}' stop-opacity='0.55'/>` +
        `<stop offset='1' stop-color='${glow}' stop-opacity='0'/></radialGradient>` +
        `<filter id='b' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='4.2'/></filter></defs>` +
        `<ellipse cx='${from[0]}' cy='0' rx='150' ry='110' fill='url(#s)'/>` +
        `<g ${g}><g filter='url(#b)' opacity='0.8'>${strokes(net, glow, 10)}</g>${strokes(net, glow, 3.4)}${strokes(net, core, 1.5)}</g></svg>`,
    ),
  );
}

/** Lightning's paint: the storm, its clouds and the bolt's core, all inside the clamp. */
export function lightningInks(base: string, lo: string, hi: string): { storm: string; cloud: string; core: string } {
  const storm = stoneFor(base);
  return {
    storm,
    cloud: withinInk(mixOklab(storm, mixOklab(lo, hi, 0.5), 0.35), base),
    // The brightest bolt the seat can afford: white on gold, as pale as the
    // white number allows elsewhere -- against the dark storm it still reads hot.
    core: reachToward(hi, "#ffffff", base),
  };
}

/**
 * The stone: the base pulled toward a deep, desaturated version of itself as
 * far as the life total allows. Under white ink that is all the way, so the
 * stone is dark and the glow reads as light through cracks; under black ink
 * (gold) it stops where the black number would start to sink, which keeps the
 * same ink the base implies -- nothing has to guess a second text colour.
 */
export function stoneFor(base: string): string {
  return reachToward(base, mixOklab(base, "#121212", 0.62), base);
}

/**
 * A colour pushed to a vivid light: saturated, then lifted toward white. As
 * is, only behind a number hole (Embers); the night skies clamp it (auroraSky).
 */
function vividLight(colour: string, lift: number): string {
  return mixOklab(rotateHue(colour, 0, 0.3), "#ffffff", lift);
}

/**
 * The night skies' paint (Aurora, Borealis, Ribbons). Nothing here is a
 * flash colour: the light is the brightest the seat can afford against its
 * night, so it may run behind the number and needs no hole -- the hole ate
 * most of a four-seat tile. Against a night pulled this deep, even a white-ink
 * seat's clamped light is ~5:1 brighter than the sky, which is what glows.
 */
export function auroraSky(
  base: string,
  second: string | undefined,
  mixAmount: number,
): { night: string; horizon: string; a: string; b: string; crown: string; crownB: string; star: string } {
  const night = withinInk(reachToward(base, mixOklab(rotateHue(base, -14), "#040713", 0.84), base), base);
  const glow = (c: string) => withinInk(reachToward(night, vividLight(c, 0.2), base), base);
  const turned = rotateHue(base, 40);
  const other = second ? mixOklab(turned, second, mixAmount) : turned;
  const a = glow(base);
  const b = glow(other);
  return {
    night,
    horizon: withinInk(mixOklab(night, a, 0.22), base),
    a,
    b,
    // A real aurora turns hue up its height; the crown is the colour turned.
    crown: glow(rotateHue(base, -35)),
    crownB: glow(rotateHue(other, -35)),
    star: withinInk(reachToward(night, "#ffffff", base), base),
  };
}

const TAU = Math.PI * 2;
const f1 = (n: number) => n.toFixed(1);
const unit = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Smooth 1D noise in 0..1 that repeats exactly every W: a few sines of whole
 * cycle counts at seeded phases, so a tiled image built on it has no seam.
 */
function periodicNoise(rand: () => number, W: number, cycles: number[]): (x: number) => number {
  const waves = cycles.map((k) => ({ k, p: rand() * TAU, a: 1 / k ** 0.6 }));
  const total = waves.reduce((n, w) => n + w.a, 0);
  return (x) => 0.5 + waves.reduce((n, w) => n + w.a * Math.sin((TAU * w.k * x) / W + w.p), 0) / (2 * total);
}

/** A curve y(x) across x0..x1 as path points, optionally traced backwards. */
function curvePts(y: (x: number) => number, x0: number, x1: number, back = false): string {
  const pts: string[] = [];
  for (let x = x0; x <= x1 + 0.01; x += 4) pts.push(`${f1(x)} ${f1(y(x))}`);
  if (back) pts.reverse();
  return pts.join("L");
}

/** One sheet of aurora light: where its lower border runs and how it is lit. */
interface Sheet {
  id: string;
  W: number;
  H: number;
  /** It repeats every W sideways: every shape and the noise are periodic in W. */
  tiles: boolean;
  edge: (x: number) => number;
  /** How far the light rises off the border, in units: fixed, or varying along it (a ribbon). */
  reach: number | ((x: number) => number);
  /** Brightness along the border, 0..1. */
  along: (x: number) => number;
  light: string;
  crown: string;
  /** Rays: tall-stretched noise multiplied in at `depth`; `cut` keeps only the brightest. */
  rays: { freq: string; seed: number; depth: number; cut: number };
  /** Opacity of the bright border line and of the glow around it (0: none). */
  hem: number;
  glow: number;
}

/**
 * One sheet of aurora light as SVG markup. The light rises off its lower
 * border in thin bands that follow the border exactly, each fainter than the
 * one below and turning to the crown colour as it climbs, blurred vertically
 * into one smooth ramp: brightest all along the border and fading upward
 * from every point of it, however the border folds. Rays come from noise
 * stretched tall and multiplied in, so they are irregular in width and
 * spacing -- evenly spaced strips beat into stripes. The border itself is a
 * thin blurred line with a wider glow around it.
 */
function sheetMarkup(s: Sheet): string {
  const { id, W, H, edge } = s;
  const x0 = -24;
  const x1 = W + 24;
  const K = 14;
  const r = s.reach;
  const reach = typeof r === "number" ? () => r : r;
  let total = 0;
  for (let i = 0; i <= 40; i++) total += reach((W * i) / 40);
  // The blur, lip and glow are sized from the mean band.
  const step = total / 41 / K;
  const grad = (gid: string, colour: string) => {
    let stops = "";
    for (let i = 0; i <= 40; i++) {
      stops += `<stop offset='${(i / 40).toFixed(3)}' stop-color='${colour}' stop-opacity='${unit(s.along((W * i) / 40)).toFixed(3)}'/>`;
    }
    return `<linearGradient id='${gid}' gradientUnits='userSpaceOnUse' x1='0' y1='0' x2='${W}' y2='0' spreadMethod='${s.tiles ? "repeat" : "pad"}'>${stops}</linearGradient>`;
  };
  let lit = "";
  let crowned = "";
  for (let k = 0; k < K; k++) {
    const t = k / K;
    const band = `M${curvePts((x) => edge(x) - (k * reach(x)) / K, x0, x1)}L${curvePts((x) => edge(x) - ((k + 1) * reach(x)) / K, x0, x1, true)}Z`;
    const op = (1 - t) ** 1.5;
    const c = unit((t - 0.15) / 0.6);
    const toCrown = c * c * (3 - 2 * c);
    if (op * (1 - toCrown) > 0.01) lit += `<path d='${band}' fill-opacity='${(op * (1 - toCrown)).toFixed(3)}'/>`;
    if (op * toCrown > 0.01) crowned += `<path d='${band}' fill-opacity='${(op * toCrown).toFixed(3)}'/>`;
  }
  const { freq, seed, depth, cut } = s.rays;
  // Noise v (about 0.2..0.8) to contrast g about 0.5, then cut and rescaled.
  const g = 2.4;
  const row = `${(g / (1 - cut)).toFixed(3)} 0 0 0 ${((0.5 - 0.5 * g - cut) / (1 - cut)).toFixed(3)}`;
  const rx = s.tiles ? 0 : -30;
  const rw = s.tiles ? W : W + 60;
  const lip = step * 0.6;
  const edgeD = `M${curvePts(edge, x0, x1)}`;
  const region = `filterUnits='userSpaceOnUse' x='-30' y='-30' width='${W + 60}' height='${H + 60}'`;
  const defs =
    grad(`${id}l`, s.light) +
    grad(`${id}k`, s.crown) +
    `<filter id='${id}f' filterUnits='userSpaceOnUse' x='${rx}' y='-30' width='${rw}' height='${H + 60}' color-interpolation-filters='sRGB'>` +
    `<feGaussianBlur in='SourceGraphic' stdDeviation='0 ${f1(step * 0.9)}' result='s'/>` +
    // Noise is the costly primitive to rasterise, so a sheet without rays skips it.
    (depth > 0
      ? `<feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='2' seed='${seed}' stitchTiles='stitch' result='t'/>` +
        `<feColorMatrix in='t' type='matrix' values='${row} ${row} ${row} ${row}' result='n'/>` +
        `<feComposite in='s' in2='n' operator='arithmetic' k1='${depth}' k2='${(1 - depth).toFixed(2)}' k3='0' k4='0'/>`
      : "") +
    `</filter>` +
    `<clipPath id='${id}c'><path d='M${curvePts((x) => edge(x) + lip, x0, x1)}L${x1} -60L${x0} -60Z'/></clipPath>` +
    `<filter id='${id}h' ${region}><feGaussianBlur stdDeviation='1.1'/></filter>` +
    `<filter id='${id}g' ${region}><feGaussianBlur stdDeviation='${f1(step * 1.6)}'/></filter>`;
  return (
    defs +
    (s.glow
      ? `<path d='${edgeD}' fill='none' stroke='url(#${id}l)' stroke-width='${f1(step * 2.4)}' stroke-opacity='${s.glow}' filter='url(#${id}g)'/>`
      : "") +
    `<g clip-path='url(#${id}c)'><g filter='url(#${id}f)'>` +
    `<g fill='url(#${id}l)'>${lit}</g><g fill='url(#${id}k)'>${crowned}</g></g></g>` +
    (s.hem
      ? `<path d='${edgeD}' fill='none' stroke='url(#${id}l)' stroke-width='1.8' stroke-opacity='${s.hem}' filter='url(#${id}h)'/>`
      : "")
  );
}

/** A sheet stretched over its box. */
function sheetSvg(W: number, H: number, body: string): string {
  return svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}' preserveAspectRatio='none'>${body}</svg>`,
  );
}

/**
 * Aurora: a curtain of rayed light hanging across the sky, tiling sideways. Its
 * lower border folds along a slow curve and is brightest where the sheet
 * pleats edge-on; soft rays rise off it and turn to the crown colour as they
 * fade. `shimmer` bakes only the brightest rays of the same curtain (its own
 * noise seed per value), the layers whose opacity flickers.
 */
export function auroraCurtainUri(
  light: string,
  crown: string,
  seed: number,
  hemAt: number,
  reach: number,
  shimmer = 0,
): string {
  const key = ["aurora-curtain", light, crown, seed, hemAt, reach, shimmer].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const W = 480;
  const H = 320;
  const rand = seeded(seed);
  const [p1, p2] = [rand(), rand()].map((r) => r * TAU);
  const pleat = periodicNoise(rand, W, [2, 3, 5, 8]);
  const edge = (x: number) =>
    H * hemAt + H * 0.06 * Math.sin((TAU * 2 * x) / W + p1) + H * 0.028 * Math.sin((TAU * 5 * x) / W + p2);
  const body = sheetMarkup({
    id: "c",
    W,
    H,
    tiles: true,
    edge,
    reach: H * reach,
    along: (x) => 0.22 + 0.78 * unit((pleat(x) - 0.2) / 0.6) ** 1.3,
    light,
    crown,
    rays: shimmer
      ? { freq: "0.1 0.006", seed: seed + 97 * shimmer, depth: 1, cut: 0.52 }
      : { freq: "0.08 0.004", seed, depth: 0.36, cut: 0 },
    hem: shimmer ? 0 : 0.9,
    glow: shimmer ? 0 : 0.55,
  });
  return bake(key, sheetSvg(W, H, body));
}

/**
 * Borealis: one great arch of light from horizon to horizon, the long-exposure kind: a
 * clean bright lower border glowing a little below itself and a broad haze
 * rising off it into the crown colour, both ends fading into the night. All
 * glow, barely any rays. `knots` bakes only a few bright stretches of the
 * same arc (its own pattern per value); cross-fading them moves light along it.
 */
export function auroraArcUri(
  light: string,
  crown: string,
  seed: number,
  lowAt: number,
  bow: number,
  reach: number,
  knots = 0,
): string {
  const key = ["aurora-arc", light, crown, seed, lowAt, bow, reach, knots].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const W = 600;
  const H = 300;
  const rand = seeded(seed);
  const p1 = rand() * TAU;
  const swell = periodicNoise(rand, W, [1, 2, 3, 5]);
  const knot = periodicNoise(seeded(seed * 7 + knots), W, [3, 4, 6]);
  const edge = (x: number) =>
    H * lowAt - H * bow * Math.sin((Math.PI * x) / W) + H * 0.025 * Math.sin((TAU * 1.5 * x) / W + p1);
  const taper = (x: number) => {
    const t = unit(Math.min(x / (W * 0.16), (W - x) / (W * 0.16)));
    return t * t * (3 - 2 * t);
  };
  const body = sheetMarkup({
    id: "a",
    W,
    H,
    tiles: false,
    edge,
    reach: H * reach * (knots ? 0.55 : 1),
    along: knots
      ? (x) => taper(x) * unit((knot(x) - 0.55) * 4)
      : (x) => taper(x) * (0.5 + 0.5 * swell(x)),
    light,
    crown,
    rays: { freq: "0.06 0.003", seed, depth: knots ? 0 : 0.3, cut: 0 },
    hem: 0.85,
    glow: 0.6,
  });
  return bake(key, sheetSvg(W, H, body));
}

/**
 * Ribbons: a ribbon of light drifting across the sky, tiling sideways. It twists:
 * where it turns edge-on it narrows and brightens, where it turns face-on it
 * widens and dims. A bright lower border and light rising off it that fades
 * out exactly at its top edge, however wide the ribbon is there. No rays: silk.
 */
export function auroraRibbonUri(light: string, crown: string, seed: number, centre: number, thick: number): string {
  const key = ["aurora-ribbon", light, crown, seed, centre, thick].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const W = 480;
  const H = 240;
  const rand = seeded(seed);
  const [p1, p2, p3] = [rand(), rand(), rand()].map((r) => r * TAU);
  const mid = (x: number) =>
    H * centre + H * 0.12 * Math.sin((TAU * x) / W + p1) + H * 0.05 * Math.sin((TAU * 2 * x) / W + p2);
  const face = (x: number) => Math.abs(Math.cos((Math.PI * 3 * x) / W + p3));
  const span = (x: number) => H * thick * (0.4 + 0.6 * face(x));
  const body = sheetMarkup({
    id: "r",
    W,
    H,
    tiles: true,
    edge: (x) => mid(x) + span(x) / 2,
    reach: span,
    along: (x) => 0.4 + 0.6 * (1 - face(x)) ** 1.5,
    light,
    crown,
    rays: { freq: "0.07 0.006", seed, depth: 0, cut: 0 },
    hem: 0.8,
    glow: 0.45,
  });
  return bake(key, sheetSvg(W, H, body));
}

/** A sparse tile of stars: fine points of varied size and brightness, a few with a soft halo. */
export function auroraStarsUri(colour: string, size: number, seed: number, count: number): string {
  const rand = seeded(seed);
  let body = "";
  for (let i = 0; i < count; i++) {
    const x = 2 + rand() * (size - 4);
    const y = 2 + rand() * (size - 4);
    const r = 0.35 + 0.75 * rand() ** 3;
    const o = 0.3 + 0.7 * rand();
    if (r > 0.75) body += `<circle cx='${f1(x)}' cy='${f1(y)}' r='${f1(r * 2.6)}' fill='${colour}' opacity='0.12'/>`;
    body += `<circle cx='${f1(x)}' cy='${f1(y)}' r='${r.toFixed(2)}' fill='${colour}' opacity='${o.toFixed(2)}'/>`;
  }
  return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`);
}

/**
 * Embers' clamped paint: the seat's part, which may run behind the life
 * total. `coal` is the ground, `deep` the far side of it, `ember` the
 * brightest fire the number allows, `dim` the banked glow between, and
 * `ember2` the second colour's fire (or a warmer neighbour of the first).
 */
export function emberInks(
  base: string,
  second: string | undefined,
  mixAmount: number,
): { coal: string; deep: string; dim: string; ember: string; ember2: string } {
  // Yellows and oranges darken to olive; they char toward a warm brown instead.
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  const night = r > b && g > b * 1.4 ? "#2a1206" : "#0b0807";
  const coal = reachToward(base, mixOklab(rotateHue(base, -8), night, 0.82), base);
  const fire = vividLight(base, 0.04);
  const ember = reachToward(coal, fire, base);
  const src2 = second ? vividLight(mixOklab(base, second, mixAmount), 0.04) : rotateHue(fire, 22, 0.1);
  return {
    coal,
    deep: withinInk(mixOklab(coal, "#000000", 0.35), base),
    dim: mixOklab(coal, ember, 0.42),
    ember,
    ember2: reachToward(coal, src2, base),
  };
}

/**
 * Fire's own colours, hottest first. An ember is these whatever the seat -- a
 * blue ember is not an ember -- so they are flash colours, painted only in
 * layers the number hole dims (to a third, behind the life total).
 */
export const FIRE = {
  white: "#fffaf0",
  yellow: "#ffd45e",
  orange: "#ff8a1f",
  red: "#e3420d",
  deep: "#a3200a",
} as const;

/**
 * The same fire for a light ground (black ink), where white-yellow washes
 * out: an amber core, red-orange cooling, and soot-dark halos, so each ember
 * burns inside its own dark glow.
 */
export const FIRE_ON_LIGHT = {
  white: "#ffd04a",
  yellow: "#ff7a10",
  orange: "#e8400a",
  red: "#6a1004",
  deep: "#240501",
} as const;

/** `over` painted on `under` at `alpha`, as the compositor blends (sRGB). */
export function composite(under: string, over: string, alpha: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) => Math.round(ch(under, i) + (ch(over, i) - ch(under, i)) * alpha).toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * How much of Embers' fire the number hole lets through behind the life
 * total: the most (up to half) at which every fire colour, laid over the
 * ground behind the number, still clears MIN_CONTRAST against it. A
 * white-ink seat keeps its embers, dimmed; a light seat, whose soot halos would
 * sink a black number, may keep almost none.
 */
export function emberHoleKeep(base: string, grounds: string[], fire: string[]): number {
  const ink = textOn(base);
  const ok = (a: number) => grounds.every((g) => fire.every((c) => contrastRatio(ink, composite(g, c, a)) >= MIN_CONTRAST));
  let a = 0.5;
  while (a > 0 && !ok(a)) a = Math.round((a - 0.02) * 100) / 100;
  return Math.max(0, a);
}

/**
 * Heat haze: noise stretched tall into soft rising streaks, tiled seamlessly
 * so a layer can scroll it up by exactly one tile and loop.
 */
export function hazeDataUri(colour: string, seed: number): string {
  const [r, g, b] = channels(colour);
  return svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='320'>` +
      `<filter id='z' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>` +
      `<feTurbulence type='fractalNoise' baseFrequency='0.025 0.0125' numOctaves='2' seed='${seed}' stitchTiles='stitch'/>` +
      `<feColorMatrix type='matrix' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 0 0'/>` +
      `</filter><rect width='160' height='320' filter='url(#z)'/>` +
      `<filter id='y' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>` +
      `<feTurbulence type='fractalNoise' baseFrequency='0.025 0.0125' numOctaves='2' seed='${seed}' stitchTiles='stitch'/>` +
      `<feColorMatrix type='matrix' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 2.2 -1'/>` +
      `</filter><rect width='160' height='320' filter='url(#y)'/></svg>`,
  );
}

type Thread = "base" | "lo" | "hi";

/** Tartan's sett: the run of thread colours and widths (px) that repeats. */
export const TARTAN_SETT: [Thread, number][] = [
  ["lo", 14],
  ["base", 4],
  ["lo", 3],
  ["base", 20],
  ["hi", 3],
  ["base", 20],
];

/**
 * Where two threads of different colours cross, a woven cloth shows them
 * half and half. That is drawn here as one OPAQUE colour, the OKLab midpoint:
 * two translucent bands laid over each other would average through sRGB and
 * go to mud, and would show the top band's colour more than the bottom's.
 * Each blend is clamped like every other colour a look paints.
 */
export function tartanCrossing(a: string, b: string, base: string): string {
  return a === b ? a : withinInk(mixOklab(a, b, 0.5), base);
}

/**
 * One repeat of the plaid as an SVG tile: the warp runs the sett across, the
 * weft runs it down, and every cell of the grid is the crossing of the two.
 * Integer edges keep every band crisp.
 */
export function tartanDataUri(base: string, lo: string, hi: string): { uri: string; size: number; colours: string[] } {
  const thread: Record<Thread, string> = { base, lo, hi };
  const size = TARTAN_SETT.reduce((n, [, w]) => n + w, 0);
  const used = new Set<string>();
  let body = "";
  let y = 0;
  for (const [weft, h] of TARTAN_SETT) {
    let x = 0;
    for (const [warp, w] of TARTAN_SETT) {
      const c = tartanCrossing(thread[warp], thread[weft], base);
      used.add(c);
      body += `<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='${c}'/>`;
      x += w;
    }
    y += h;
  }
  return {
    uri: svgUrl(
      `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' shape-rendering='crispEdges'>${body}</svg>`,
    ),
    size,
    colours: [...used],
  };
}

/** Stained glass's panes live in a box this many units across and down, stretched over the tile. */
export const GLASS_BOX: [number, number] = [240, 400];

/**
 * Each site's Voronoi cell inside the convex polygon `start`: the polygon
 * clipped by the perpendicular bisector to every other site.
 */
function clipCells(sites: [number, number][], start: [number, number][]): [number, number][][] {
  return sites.map(([sx, sy], i) => {
    let poly = start;
    sites.forEach(([tx, ty], j) => {
      if (j === i || poly.length === 0) return;
      // Keep the half-plane nearer this site: (p - mid) . (t - s) <= 0.
      const [nx, ny] = [tx - sx, ty - sy];
      const [mx, my] = [(sx + tx) / 2, (sy + ty) / 2];
      const side = (p: [number, number]) => (p[0] - mx) * nx + (p[1] - my) * ny;
      const out: [number, number][] = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length];
        const a = side(p);
        const b = side(q);
        if (a <= 0) out.push(p);
        if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
          const t = a / (a - b);
          out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
        }
      });
      poly = out;
    });
    return poly;
  });
}

/** One colour of glass with light behind it: bright where it is lit, its body, and darker by the leading. */
interface Glass {
  glow: string;
  mid: string;
  edge: string;
}

/** Stained glass's paint (see jewelInks). */
export interface JewelInks {
  own: Glass;
  alt: Glass;
  acc: Glass;
  /** The seat's glass pushed the way that gains contrast, for variety without mud. */
  far: Glass;
  leading: string;
  /** The rounded top of the lead came, a thin lighter line down its middle. */
  came: string;
  sheen: string;
  colours: string[];
}

/**
 * Jewel glass from the seat's colour: the seat pushed richer (own), a
 * neighbour of it on the wheel (alt), an accent that is the second colour
 * when one is chosen, else the seat turned the other way (amber on gold, teal
 * on blue), and a far glass for variety. Every glass is lit and shaded only
 * as far as the life total allows, and the leading goes as near black as it can.
 */
export function jewelInks(base: string, lo: string, hi: string, second?: string): JewelInks {
  const fromBrown = (c: string) => brownDistance(c);
  const rich = (c: string, deg = 0, sat = 0.18) => withinInk(rotateHue(c, deg, sat), base);
  // Lit glass is saturated before it is lifted, and its shade stops well
  // short of black: lifting straight toward white greyed deep glass to dusty
  // mauve, and near-black edges read as wine-brown.
  const glass = (mid: string): Glass => ({
    glow: mixOklab(mid, reachToward(mid, vividLight(mid, 0.35), base), 0.75),
    mid,
    // Amber shades only a little: any deeper and it is brown.
    edge: mixOklab(mid, reachToward(mid, mixOklab(rotateHue(mid, -12, 0.25), "#000000", 0.6), base), fromBrown(mid) < 0.08 ? 0.3 : 0.5),
  });
  const own = glass(rich(base));
  const alt = glass(rich(base, 14, 0.2));
  // A second colour the white number forces darker turns toward red: dark yellow reads amber, not olive.
  const darkened = (c: string) => textOn(base) === "#ffffff" && contrastRatio("#ffffff", c) < MIN_CONTRAST;
  const acc = glass(second ? rich(second, darkened(second) ? -14 : 0, 0.15) : rich(base, -32, 0.22));
  // The far glass moves the way that gains contrast: deeper under a white
  // number, paler under a black one. Deep glass only stays a jewel away from
  // orange (dark orange is brown), so it turns whichever way lands further from it.
  const whiteInk = textOn(base) === "#ffffff";
  const deep = (deg: number) => withinInk(mixOklab(rotateHue(own.mid, deg, 0.2), "#000000", 0.25), base);
  const far = glass(
    whiteInk
      ? [deep(36), deep(-36)].sort((a, b) => fromBrown(b) - fromBrown(a))[0]
      : mixOklab(own.mid, reachToward(own.mid, "#fffbe8", base), 0.35),
  );
  const leading = reachToward(lo, mixOklab(lo, "#000000", 0.88), base);
  const came = withinInk(mixOklab(leading, own.mid, 0.4), base);
  const sheen = reachToward(hi, "#ffffff", base);
  const colours = [own, alt, acc, far].flatMap((g) => [g.glow, g.mid, g.edge]);
  return { own, alt, acc, far, leading, came, sheen, colours: [...new Set([...colours, leading, came, sheen])] };
}

/** How far round the wheel, in turns (0..0.5), a colour sits from orange: where darkened glass reads brown. */
export function brownDistance(c: string): number {
  return Math.abs(((oklchOf(c).h - 0.17 + 1.5) % 1) - 0.5);
}

const n1 = (n: number) => n.toFixed(1);
const at = ([x, y]: [number, number]) => `${n1(x)} ${n1(y)}`;

/** A pane's gradient: lit a little off its middle, darkening toward its leading. */
function paneGradient(id: string, g: Glass, cx = 0.42, cy = 0.38): string {
  return (
    `<radialGradient id='${id}' cx='${cx}' cy='${cy}' r='0.85'>` +
    `<stop offset='0' stop-color='${g.glow}'/><stop offset='0.6' stop-color='${g.mid}'/><stop offset='1' stop-color='${g.edge}'/></radialGradient>`
  );
}

/** Streaky cathedral glass: soft noise in the sheen colour, laid over the panes and under the leading. */
function glassTexture(id: string, colour: string, freq: string, seed: number): string {
  const [r, g, b] = channels(colour);
  return (
    `<filter id='${id}' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' seed='${seed}'/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 2.6 -1.2'/></filter>`
  );
}

/** The leading over every pane edge in `d`: a dark came with a thin lit line down its middle, a fixed width in px. */
function leadPass(d: string, ink: JewelInks, width: number): string {
  const v = `vector-effect='non-scaling-stroke'`;
  return (
    `<g fill='none' stroke-linejoin='round' stroke-linecap='round'>` +
    `<path d='${d}' stroke='${ink.leading}' stroke-width='${width}' ${v}/>` +
    `<path d='${d}' stroke='${ink.came}' stroke-width='${(width * 0.28).toFixed(2)}' ${v}/></g>`
  );
}

/**
 * Stained glass's panes: a few large Tiffany pieces. A Voronoi diagram worked in a
 * sheared, squashed space, so the cells come back long and leaning one way
 * like cut opalescent glass, and every inner edge is then bent into a gentle
 * S. A shared edge is bent the same way from both sides: its curve is seeded
 * from its two endpoints, in a fixed order.
 */
export function tiffanyPanes(seed: number): { d: string; tone: number }[] {
  const rand = seeded(seed);
  const [W, H] = GLASS_BOX;
  const [c, s, sq] = [Math.cos(0.62), Math.sin(0.62), 1.9];
  const T = ([x, y]: [number, number]): [number, number] => [x * c + y * s, (-x * s + y * c) * sq];
  const back = ([u, v]: [number, number]): [number, number] => [u * c - (v / sq) * s, u * s + (v / sq) * c];
  const sites: [number, number][] = [];
  const [cols, rows] = [3, 4];
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++)
      sites.push([((k + 0.2 + rand() * 0.6) * W) / cols, ((r + 0.2 + rand() * 0.6) * H) / rows]);
  const box: [number, number][] = [[0, 0], [W, 0], [W, H], [0, H]];
  const cells = clipCells(sites.map(T), box.map(T)).map((p) => p.map(back));
  const key = ([x, y]: [number, number]) => `${Math.round(x * 2)},${Math.round(y * 2)}`;
  const edge = (a: [number, number], b: [number, number]) => [key(a), key(b)].sort().join("|");
  const onBox = (a: [number, number], b: [number, number]) =>
    [0, W].some((x) => Math.abs(a[0] - x) < 0.5 && Math.abs(b[0] - x) < 0.5) ||
    [0, H].some((y) => Math.abs(a[1] - y) < 0.5 && Math.abs(b[1] - y) < 0.5);
  const bend = (a: [number, number], b: [number, number]): string => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (onBox(a, b) || len < 14) return `L${at(b)}`;
    const forward = key(a) < key(b);
    const [p, q] = forward ? [a, b] : [b, a];
    let h = 7;
    for (const ch of edge(a, b)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
    const r = seeded(h);
    const [k1, k2] = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const c1: [number, number] = [p[0] + dx / 3 - dy * k1, p[1] + dy / 3 + dx * k1];
    const c2: [number, number] = [p[0] + (2 * dx) / 3 - dy * k2, p[1] + (2 * dy) / 3 + dx * k2];
    return forward ? `C${at(c1)} ${at(c2)} ${at(q)}` : `C${at(c2)} ${at(c1)} ${at(p)}`;
  };
  // Neighbours share an edge; no two touching panes get the same glass.
  const edges = cells.map((p) => new Set(p.map((v, i) => edge(v, p[(i + 1) % p.length]))));
  const touching = (i: number, j: number) => [...edges[i]].some((e) => edges[j].has(e));
  const tone: number[] = cells.map(() => -1);
  const order = cells.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let accents = 0;
  for (const i of order) {
    const taken = new Set(cells.map((_, j) => (j !== i && touching(i, j) ? tone[j] : -1)));
    if (accents < 3 && !taken.has(2)) {
      tone[i] = 2;
      accents++;
      continue;
    }
    tone[i] = [0, 1, 3, 2].find((t) => !taken.has(t)) ?? 0;
  }
  return cells.map((p, i) => ({
    d: `M${at(p[0])}` + p.map((v, k) => bend(v, p[(k + 1) % p.length])).join("") + "Z",
    tone: tone[i],
  }));
}

const TIFFANY = tiffanyPanes(11);

/** Stained glass: a dozen big opalescent panes in curving leading, Tiffany-style, stretched over the tile. */
export function tiffanyDataUri(ink: JewelInks): string {
  const key = ["tiffany", ...ink.colours].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const [W, H] = GLASS_BOX;
  const defs =
    paneGradient("g0", ink.own) +
    paneGradient("g1", ink.alt, 0.6, 0.45) +
    paneGradient("g2", ink.acc, 0.5, 0.4) +
    paneGradient("g3", ink.far, 0.4, 0.55) +
    glassTexture("t", ink.sheen, "0.03 0.045", 9);
  const fills = TIFFANY.map((p) => `<path d='${p.d}' fill='url(#g${p.tone})'/>`).join("");
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}' preserveAspectRatio='none'>` +
    `<defs>${defs}</defs>${fills}<rect width='${W}' height='${H}' filter='url(#t)' opacity='0.2'/>` +
    leadPass(TIFFANY.map((p) => p.d).join(""), ink, 5) +
    leadPass(`M0 0H${W}V${H}H0Z`, ink, 7) +
    `</svg>`;
  return bake(key, svgUrl(svg));
}

/**
 * Halftone's screens: rows of dots on a square lattice turned to `angle`,
 * each row one dashed stroke whose zero-length dashes and round caps draw a
 * dot every `pitch` units. Pitch and every row and dot position are whole
 * units in the lattice's own frame, so the screen is regular and nothing is
 * resampled. Dot size grades along the lattice's own axis, row by row, from
 * `r0` at one side of the box to `r1` at the other, so no dot is ever cut by
 * a change of size.
 */
export function dotScreen(
  colour: string,
  { size, pitch, angle, r0, r1, dx = 0, dy = 0 }: { size: number; pitch: number; angle: number; r0: number; r1: number; dx?: number; dy?: number },
): string {
  const half = Math.ceil((size * Math.SQRT2) / 2 / pitch) * pitch;
  const c = size / 2;
  let rows = "";
  for (let u = -half; u <= half; u += pitch) {
    const t = (u + half) / (2 * half);
    const r = r0 + (r1 - r0) * t;
    if (r < 0.3) continue;
    rows += `<path d='M${u} ${-half}V${half}' stroke-width='${(2 * r).toFixed(2)}'/>`;
  }
  return (
    `<g transform='translate(${c + dx} ${c + dy}) rotate(${angle})' stroke='${colour}' ` +
    `stroke-linecap='round' stroke-dasharray='0 ${pitch}' fill='none'>${rows}</g>`
  );
}

/** One halftone print: the shadow screen, and the highlight's misregistered over it. */
export function halftoneDataUri(base: string, lo: string, hi: string): string {
  const key = ["halftone", base, lo, hi].join("|");
  const hit = baked.get(key);
  if (hit) return hit;
  const S = 400;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${S}' height='${S}' viewBox='0 0 ${S} ${S}' preserveAspectRatio='xMidYMid slice'>` +
    `<rect width='${S}' height='${S}' fill='${base}'/>` +
    dotScreen(lo, { size: S, pitch: 14, angle: 45, r0: -3, r1: 9.5 }) +
    dotScreen(hi, { size: S, pitch: 14, angle: 255, r0: -3, r1: 6, dx: 4, dy: 3 }) +
    `</svg>`;
  return bake(key, svgUrl(svg));
}

/**
 * A look id is `<colours>` or `<colours>-<style>`, where colours is one or two
 * tokens joined by `~`, each either a named hue or a #rrggbb literal.
 *
 *   blue                  blue, solid
 *   blue-lava             blue, lava
 *   #aabbcc-lava          a custom colour
 *   blue~green-lava       two colours
 *
 * Parsing splits at the LAST dash: a style id never contains one, but a colour
 * spec can. That is also what keeps every legacy id valid unchanged.
 */
export function lookId(
  colourSpec: string,
  styleId: string,
  mixAmount = 1,
): string {
  // A mix only means something with two colours, and a full mix is the
  // default -- both are left out of the id so existing ids are unchanged.
  const spec =
    colourSpec.includes("~") && mixAmount < 1
      ? `${colourSpec}@${Math.round(mixAmount * 100)}`
      : colourSpec;
  return styleId === "solid" ? spec : `${spec}-${styleId}`;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Resolves one colour token to a hex value, or null if it is meaningless. */
function tokenToHex(token: string): string | null {
  if (HEX.test(token)) return token;
  return HUES.find((h) => h.id === token)?.base ?? null;
}

/**
 * Retired style ids and the style each became. A stored look whose style was
 * cut or merged resolves to its replacement with the player's colours kept,
 * instead of failing to parse and dropping to the bare seat colour. Add an
 * entry in the same change that removes a style from LOOK_STYLES.
 */
export const STYLE_ALIASES = new Map<string, string>([
  // 2026-12-12: Drift and Nebula looked the same as Lava, Marble the same as Smoke.
  ["drift", "lava"],
  ["nebula", "lava"],
  ["marble", "smoke"],
]);

export function parseLookId(
  id: string,
): { colourSpec: string[]; styleId: string; mix: number } | null {
  const dash = id.lastIndexOf("-");
  // A trailing dash, or a dash that is part of nothing, is malformed.
  const hasStyle = dash > 0 && dash < id.length - 1;
  const spec = hasStyle ? id.slice(0, dash) : id;
  const rawStyle = hasStyle ? id.slice(dash + 1) : "solid";
  const styleId = STYLE_ALIASES.get(rawStyle) ?? rawStyle;
  if (!LOOK_STYLES.some((s) => s.id === styleId)) return null;

  // The mix rides on the colour spec as @<percent>. `@` cannot appear in a hue
  // id or a hex literal, so it is unambiguous wherever it lands.
  const at = spec.indexOf("@");
  let mix = 1;
  let colours = spec;
  if (at !== -1) {
    colours = spec.slice(0, at);
    const pct = spec.slice(at + 1);
    // Reject rather than guess: a malformed mix means the id was not written
    // by this app, and silently defaulting would hide the corruption.
    if (!/^\d{1,3}$/.test(pct)) return null;
    const n = Number(pct);
    if (n > 100) return null;
    mix = n / 100;
  }

  const raw = colours.split("~").filter((t) => t !== "");
  if (raw.length === 0 || raw.length > 2) return null;
  if (raw.some((t) => tokenToHex(t) === null)) return null;
  // A hex that happens to be one of the presets is normalised back to the hue
  // id, so the preset swatch shows as selected instead of the colour wheel.
  // A seat's own colour is always a preset, which is exactly this case.
  const colourSpec = raw.map((t) => {
    const named = HUES.find((h) => h.base.toLowerCase() === t.toLowerCase());
    return named ? named.id : t.toLowerCase();
  });
  // A mix with nothing to mix into is meaningless; normalise it away so the
  // id round-trips to the same string it came from.
  return { colourSpec, styleId, mix: colourSpec.length === 2 ? mix : 1 };
}

export function allLookIds(): string[] {
  return HUES.flatMap((h) => LOOK_STYLES.map((s) => lookId(h.id, s.id)));
}

/**
 * The two derived colours every style paints with.
 *
 * Variety comes from rotating hue as well as shifting lightness. A dark hue
 * takes white text and so has almost no room to lighten; rotating it toward a
 * neighbour is just as visible and costs no contrast.
 *
 * Shared by the catalogue and the fallback deliberately. When the fallback
 * derived its own palette it skipped the contrast clamp entirely — harmless
 * only because the fallback happens to paint no layers, and invisible to the
 * catalogue test, which iterates allLookIds() and never sees it.
 */
function paletteFor(base: string): { lo: string; hi: string } {
  // `within` clamps against the ink of the colour it is handed, which after
  // the hue rotation is not always the base's ink: #ff8800 takes black text,
  // but rotated toward red it would take white, so its shadow was clamped the
  // wrong way and came out at 2.6:1. withinInk re-checks against the ink the
  // tile really uses. It leaves any colour that already passes untouched, so
  // no preset changes.
  return {
    lo: withinInk(within(rotateHue(base, -22, 0.05), LO), base),
    hi: withinInk(within(rotateHue(base, 20, 0.08), HI), base),
  };
}

function build(
  colourSpec: string[],
  style: LookStyle,
  mixAmount = 1,
): ResolvedLook {
  const colours = colourSpec.map((t) => tokenToHex(t) as string);
  const base = colours[0];
  // The second colour, when given, supplies the highlight; the shadow always
  // comes from the first so the tile still reads as that seat's colour. Both
  // are clamped against the ink chosen for the base, which is why a custom
  // colour picked from a wheel cannot break legibility.
  //
  // The mix blends the SOURCE colour before the highlight is derived, rather
  // than blending two finished highlights. That keeps the whole slider inside
  // the clamp -- every position is a real colour that has been checked -- and
  // makes mix 0 land exactly on the single-colour look rather than merely near
  // it.
  const own = paletteFor(base);
  let lo = own.lo;
  let hi = own.hi;
  if (colours[1]) {
    // The second colour keeps its OWN hue. paletteFor exists to derive a
    // variation of a single hue -- it rotates by ~20 degrees and shifts
    // lightness -- which is right for inventing a highlight out of one colour
    // and wrong for a colour somebody deliberately chose: run red through it
    // and a tile ends up tan. So the second colour is only darkened and
    // lightened, never rotated.
    //
    // It reaches BOTH ends of the palette, not just the highlight. Fade and
    // Stripes read from --look-lo, so a second colour that only touched
    // --look-hi left them looking single-coloured.
    const c = colours[1];
    // One direction for the whole look, taken from the pair the player picked,
    // so the shadow and the highlight sweep the same way round the wheel
    // instead of splitting and meeting in the middle.
    const dir = hueDirection(base, c);
    lo = mix(own.lo, shift(c, -0.16), mixAmount, dir);
    hi = mix(own.hi, shift(c, 0.1), mixAmount, dir);
    // Clamp after blending: contrast is not linear, so two colours that each
    // clear the bar can blend to one that does not.
    lo = withinInk(lo, base);
    hi = withinInk(hi, base);
  }
  const vars: Record<string, string> = {
    "--look-base": base,
    "--look-lo": lo,
    "--look-hi": hi,
  };
  if (style.id === "smoke") vars["--look-noise"] = noiseDataUri(hi, 0.022, 4, 11, 0.78);
  // Colours a style paints beyond base, lo and hi. Each one is derived inside
  // the contrast clamp and listed here so looks.test.ts checks it.
  const extra: string[] = [];
  // Colours painted only behind a number hole, outside the clamp.
  const flash: string[] = [];
  const two = colours[1] && SECOND_FEATURE.has(style.id) ? secondInk(base, colours[1], mixAmount) : null;
  if (two) {
    vars["--look-two"] = two;
    extra.push(two);
  }
  if (two && style.id === "smoke") vars["--look-wisps"] = wispDataUri(two, 23);
  if (style.id === "glitter") {
    const g = glitterInks(base, lo, hi);
    vars["--look-ground"] = g.ground;
    vars["--look-sheen-lo"] = g.sheenLo;
    vars["--look-sheen-hi"] = g.sheenHi;
    // A second colour is cut into the bed and gets the second fleck tile to
    // itself: its own colour (behind the hole, so unclamped) and a pale tint.
    const field = two ? [...g.field, two, two, two] : g.field;
    const flashB = colours[1]
      ? [mixOklab(base, colours[1], mixAmount), mixOklab(mixOklab(base, colours[1], mixAmount), "#ffffff", 0.45)]
      : g.flash;
    // The bed: two static facet tiles at prime sizes, under everything.
    vars["--look-bed-a"] = facetDataUri(61, 5, 300, field, 0.4, 1.3);
    vars["--look-bed-b"] = facetDataUri(83, 12, 420, field, 0.35, 1.0);
    // The flashes: two winking fleck tiles and a tile of star glints.
    vars["--look-flash-a"] = facetDataUri(97, 3, 190, g.flash, 0.45, 1.8);
    vars["--look-flash-b"] = facetDataUri(127, 8, 290, flashB, 0.35, 1.2);
    vars["--look-glints"] = glintDataUri(173, 21, 4, g.flash[0]);
    extra.push(g.ground, g.sheenLo, g.sheenHi, ...g.field);
    flash.push(...g.flash, ...(colours[1] ? flashB : []));
  }
  if (style.id === "hearts") {
    const heart = heartInk(base, lo, hi);
    vars["--look-heart"] = heartDataUri(heart);
    // Every other heart is the second colour, denser than the first: at the
    // first's see-through alpha a hue change alone washed out to mud.
    if (two) vars["--look-heart-2"] = heartDataUri(two, SECOND_HEART_ALPHA);
    extra.push(heart);
  }
  if (style.id === "foil") {
    // The brightest light the seat can afford, so the sweep reads as a shine
    // rather than a tint.
    const sheen = reachToward(hi, "#ffffff", base);
    vars["--look-sheen"] = sheen;
    const etch = foilEtch(base, lo, hi);
    vars["--look-etch-a"] = etch.deep;
    // A second colour takes the light line, most of the way to itself: fully
    // opaque it read as pinstripes rather than etch.
    const etchTwo = two ? withinInk(mixOklab(base, two, 0.65), base) : null;
    vars["--look-etch-b"] = etchTwo ?? etch.light;
    extra.push(sheen, etch.deep, etch.light, ...(etchTwo ? [etchTwo] : []));
  }
  if (style.id === "glitch") {
    const g = glitchInks(base, lo);
    vars["--look-split-r"] = g.red;
    vars["--look-split-c"] = g.cyan;
    vars["--look-scan"] = g.scan;
    extra.push(g.red, g.cyan, g.scan);
  }
  if (style.id === "fissure") {
    const inks = fissureInks(base, lo, hi);
    const art = fissureDataUris(inks);
    vars["--look-frost"] = inks.ground;
    // Soft mottling in the shadow colour, so the frost is not a flat fill.
    vars["--look-mottle"] = grainDataUri(lo, 0.5, 13, 260, { frequency: 0.03, octaves: 4, k: 1.3 });
    vars["--look-cracks"] = art.cracks;
    vars["--look-path"] = art.path;
    vars["--look-glint"] = inks.glint;
    extra.push(inks.ground, inks.gap, inks.lip, inks.glint, ...inks.tones);
  }
  if (style.id === "lightning") {
    const inks = lightningInks(base, lo, hi);
    vars["--look-storm"] = inks.storm;
    // Big soft cloud banks, lit a little toward the bolt colour.
    vars["--look-clouds"] = grainDataUri(inks.cloud, 0.45, 29, 300, { frequency: 0.011, octaves: 4, k: 1.5 });
    (["a", "b", "c", "d"] as const).forEach((k, i) => {
      vars[`--look-bolt-${k}`] = boltDataUri(i, inks.core, hi);
    });
    extra.push(inks.storm, inks.cloud, inks.core);
  }
  if (style.id === "radiance") {
    // Three quarters of the way to the accent: full white rays on gold were a
    // shout across the table, and the blend keeps every ray inside the clamp.
    const ray = withinInk(mixOklab(base, accentFor(base, lo, hi), 0.75), base);
    vars["--look-ray"] = ray;
    extra.push(ray);
  }
  if (style.id === "aurora" || style.id === "borealis" || style.id === "ribbons") {
    const sky = auroraSky(base, colours[1], mixAmount);
    vars["--look-night"] = sky.night;
    vars["--look-horizon"] = sky.horizon;
    if (style.id === "aurora") {
      vars["--look-curtain-far"] = auroraCurtainUri(sky.b, sky.crownB, 19, 0.6, 0.5);
      vars["--look-curtain-near"] = auroraCurtainUri(sky.a, sky.crown, 7, 0.8, 0.6);
      vars["--look-rays"] = auroraCurtainUri(sky.a, sky.crown, 7, 0.8, 0.6, 1);
      vars["--look-rays-2"] = auroraCurtainUri(sky.a, sky.crown, 7, 0.8, 0.6, 2);
    }
    if (style.id === "borealis") {
      vars["--look-arc-2"] = auroraArcUri(sky.b, sky.crownB, 13, 0.9, 0.62, 0.3);
      vars["--look-arc"] = auroraArcUri(sky.a, sky.crown, 5, 1.04, 0.62, 0.45);
      vars["--look-knots"] = auroraArcUri(sky.a, sky.crown, 5, 1.04, 0.62, 0.45, 1);
      vars["--look-knots-2"] = auroraArcUri(sky.a, sky.crown, 5, 1.04, 0.62, 0.45, 2);
    }
    if (style.id === "ribbons") {
      vars["--look-stars"] = auroraStarsUri(sky.star, 173, 3, 22);
      vars["--look-stars-2"] = auroraStarsUri(sky.star, 229, 9, 12);
      vars["--look-ribbon-a"] = auroraRibbonUri(sky.a, sky.crown, 4, 0.6, 0.34);
      vars["--look-ribbon-b"] = auroraRibbonUri(sky.b, sky.crownB, 11, 0.42, 0.3);
      vars["--look-ribbon-c"] = auroraRibbonUri(sky.a, sky.crown, 23, 0.52, 0.2);
    }
    extra.push(sky.night, sky.horizon, sky.a, sky.b, sky.crown, sky.crownB, sky.star);
  }
  if (style.id === "embers") {
    // The seat tints the ground, the glow and the shimmer (clamped); the
    // embers and the fire they come off are fire (flash, behind the hole).
    const ink = emberInks(base, colours[1], mixAmount);
    vars["--look-coal"] = ink.coal;
    vars["--look-deep"] = ink.deep;
    vars["--look-dim"] = ink.dim;
    vars["--look-ember"] = ink.ember;
    vars["--look-ember2"] = ink.ember2;
    vars["--look-haze"] = hazeDataUri(ink.ember, 9);
    extra.push(ink.coal, ink.deep, ink.dim, ink.ember, ink.ember2);
    const fire = textOn(base) === "#ffffff" ? FIRE : FIRE_ON_LIGHT;
    vars["--look-spark-w"] = fire.white;
    vars["--look-spark-y"] = fire.yellow;
    vars["--look-spark-o"] = fire.orange;
    vars["--look-spark-r"] = fire.red;
    vars["--look-spark-d"] = fire.deep;
    // A light ground's mid embers glow dark too (soot), not orange.
    if (fire === FIRE_ON_LIGHT) vars["--look-spark-mh"] = fire.red;
    vars["--look-fire-y"] = FIRE.yellow;
    vars["--look-fire-o"] = FIRE.orange;
    vars["--look-fire-r"] = FIRE.red;
    flash.push(...Object.values(fire));
    flash.push(...Object.values(FIRE).filter((c) => !flash.includes(c)));
    // Two bands of the hole mask add, so each lets half through.
    // The number sits on the ground (coal into deep); the glow stays at the owner's edge.
    const keep = emberHoleKeep(base, [ink.coal, ink.deep], flash);
    vars["--look-hole-band"] = `rgba(0, 0, 0, ${(keep / 2).toFixed(3)})`;
  }
  if (style.id === "tartan") {
    const plaid = tartanDataUri(base, lo, hi);
    vars["--look-tartan"] = plaid.uri;
    vars["--look-sett"] = `${plaid.size}px`;
    extra.push(...plaid.colours);
  }
  if (style.id === "stained") {
    const ink = jewelInks(base, own.lo, hi, colours[1] ? mixOklab(base, colours[1], mixAmount) : undefined);
    vars["--look-glass"] = tiffanyDataUri(ink);
    vars["--look-sheen"] = ink.sheen;
    extra.push(...ink.colours, own.lo);
  }
  if (style.id === "halftone") {
    // Opaque dots in base, the seat's own shadow and the highlight, never
    // blended. The own shadow, not the two-colour lo, which can be mud.
    vars["--look-halftone"] = halftoneDataUri(base, own.lo, hi);
    extra.push(own.lo);
  }
  const named = HUES.find((h) => h.base === base);
  return {
    id: lookId(colourSpec.join("~"), style.id, mixAmount),
    hueId: HUES.find((h) => h.id === colourSpec[0])?.id ?? "custom",
    colourSpec,
    mix: colours[1] ? mixAmount : 1,
    styleId: style.id,
    name:
      style.id === "solid"
        ? (named?.name ?? "Custom")
        : `${named?.name ?? "Custom"} ${style.name.toLowerCase()}`,
    base,
    vars,
    animated: style.animated,
    layers: style.layers,
    directional: style.directional === true,
    numberHole: style.numberHole === true,
    paintedColours: style.id === "solid" ? [base] : [base, lo, hi, ...extra],
    flashColours: flash,
  };
}

/** The look for a seat when nothing has been chosen. */
export function defaultLookFor(seat: number): ResolvedLook {
  return build([HUES[seat % HUES.length].id], LOOK_STYLES[0]);
}

/**
 * Resolves a stored look id. Legacy ids (`blue`, `blue-fade`, `blue-stripe`)
 * are already the solid/fade/stripe cases of this scheme, so they need no
 * migration. Anything unrecognised falls back to a flat fill of the player's
 * own colour, which is how tiles rendered before looks existed.
 */
export function resolveLook(
  lookId: string | undefined | null,
  color: string,
): ResolvedLook {
  const fallback: ResolvedLook = {
    id: "custom",
    hueId: "custom",
    colourSpec: [color],
    mix: 1,
    styleId: "solid",
    name: "Custom",
    base: color,
    vars: {
      "--look-base": color,
      "--look-lo": paletteFor(color).lo,
      "--look-hi": paletteFor(color).hi,
    },
    animated: false,
    layers: 0,
    directional: false,
    numberHole: false,
    paintedColours: [color],
    flashColours: [],
  };
  if (!lookId) return fallback;
  const parsed = parseLookId(lookId);
  if (!parsed) return fallback;
  const style = LOOK_STYLES.find((s) => s.id === parsed.styleId);
  if (!style) return fallback;
  return build(parsed.colourSpec, style, parsed.mix);
}

/**
 * The flat colour a player's tile is painted from.
 *
 * `player.color` is only the seat's default and never changes when a player
 * picks a new colour -- that choice lives in `player.look`. Anything that
 * stands for a player outside their tile should paint with this, or it shows
 * the colour they had before they changed it.
 */
export function playerColour(player: {
  look?: string | null;
  color: string;
}): string {
  return resolveLook(player.look, player.color).base;
}
