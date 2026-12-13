import { describe, expect, it } from "vitest";
// Vitest hands CSS imports back empty, even with ?raw, and this project has
// no Node types for tsc, so styles.css is read through a Node import whose
// name tsc does not try to resolve.
const fsName = "node:fs" as string;
const nodeFs: { readFileSync(path: string, encoding: string): string } = await import(/* @vite-ignore */ fsName);
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const css = nodeFs.readFileSync(`${cwd}/src/styles.css`, "utf8");
import {
  HEART_ALPHA,
  ETCH_CONTRAST,
  SECOND_FEATURE,
  SECOND_HEART_ALPHA,
  WISP_TABLE,
  foilEtch,
  glitchInks,
  secondInk,
  accentFor,
  boltNetwork,
  dotScreen,
  brownDistance,
  jewelInks,
  tiffanyPanes,
  emberInks,
  emberHoleKeep,
  composite,
  FIRE,
  FIRE_ON_LIGHT,
  facetDataUri,
  fissureInks,
  lightningInks,
  LOOK_STYLES,
  STYLE_GROUPS,
  shatter,
  glintDataUri,
  glitterInks,
  grainDataUri,
  heartDataUri,
  heartInk,
  NUMBER_HOLE_CLEAR,
  numberHole,
  reachToward,
  resolveLook,
  TARTAN_SETT,
  stoneFor,
  tartanCrossing,
  tartanDataUri,
} from "./looks";
import { contrastRatio, mixOklab, oklchOf, textOn } from "./colors";

/** A colour as the 0..1 channels an feColorMatrix paints it with, one per row. */
const channels3 = (h: string) =>
  [1, 3, 5].map((i) => `0 0 0 0 ${(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)}`).join(" ");

/** The SVG inside a `url("data:image/svg+xml,...")` value. */
const svgOf = (url: string) =>
  decodeURIComponent(url.replace(/^url\("data:image\/svg\+xml,/, "").replace(/"\)$/, ""));

describe("reachToward", () => {
  it("reaches pure white on a dark-ink hue, where lightening only gains contrast", () => {
    const gold = resolveLook("gold-glitter", "#000");
    expect(reachToward(gold.vars["--look-hi"], "#ffffff", gold.base)).toBe("#ffffff");
  });

  it("stops short of white on a white-ink hue, at a colour that still passes", () => {
    const blue = resolveLook("blue-glitter", "#000");
    const got = reachToward(blue.vars["--look-hi"], "#ffffff", blue.base);
    expect(got).not.toBe("#ffffff");
    expect(contrastRatio("#ffffff", got)).toBeGreaterThanOrEqual(3.05);
  });

  it("goes as far as it can, not merely somewhere safe", () => {
    // A step further toward white must fail, or the search gave up early.
    const blue = resolveLook("blue-glitter", "#000");
    const got = reachToward(blue.vars["--look-hi"], "#ffffff", blue.base);
    expect(contrastRatio("#ffffff", mixOklab(got, "#ffffff", 0.04))).toBeLessThan(3.05);
  });
});

describe("glitter", () => {
  const inks = (id: string) => {
    const l = resolveLook(id, "#000");
    return { l, g: glitterInks(l.base, l.vars["--look-lo"], l.vars["--look-hi"]) };
  };

  it("keeps the base as the ground on a dark-ink hue", () => {
    const { l, g } = inks("gold-glitter");
    expect(g.ground).toBe(l.base);
  });

  it.each(["blue", "green", "magenta", "red", "purple"])(
    "deepens the ground on %s, so a facet it can afford still shows",
    (hue) => {
      const { l, g } = inks(`${hue}-glitter`);
      // Darker than the base: more contrast for the white number, never less.
      expect(contrastRatio("#ffffff", g.ground)).toBeGreaterThan(contrastRatio("#ffffff", l.base));
      // And the brightest bed facet clearly outshines its ground.
      expect(Math.max(...g.field.map((c) => contrastRatio(c, g.ground)))).toBeGreaterThan(1.4);
    },
  );

  it("lists the whole bed and the sheen as painted, so the contrast sweep holds them", () => {
    for (const hue of ["gold", "blue", "green", "#20c0a0", "#ff8800"]) {
      const { l, g } = inks(`${hue}-glitter`);
      expect(l.paintedColours).toEqual(expect.arrayContaining([g.ground, g.sheenLo, g.sheenHi, ...g.field]));
    }
  });

  it("paints its flashes only as flash colours, never as ground the number may sit on", () => {
    const { l, g } = inks("blue-glitter");
    expect(l.numberHole).toBe(true);
    expect(l.flashColours).toEqual(g.flash);
    expect(g.flash).toContain("#ffffff");
    for (const c of g.flash) expect(l.paintedColours).not.toContain(c);
  });

  it("discriminates -- the flashes are too bright for a white number, so the hole is load-bearing", () => {
    const { l } = inks("blue-glitter");
    expect(textOn(l.base)).toBe("#ffffff");
    expect(Math.min(...l.flashColours.map((c) => contrastRatio("#ffffff", c)))).toBeLessThan(3);
  });

  it("has no dirt: the shadow facet stays close to its ground, in the hue", () => {
    for (const hue of ["gold", "blue", "green", "red", "#e0702e"]) {
      const { g } = inks(`${hue}-glitter`);
      expect(contrastRatio(g.field[0], g.ground)).toBeLessThan(1.6);
    }
  });

  it("masks the bright layers clear over the number, in both mask properties", () => {
    const rule = css.match(/\.look\[data-style="glitter"\] \.tile__look \{([^}]*)\}/);
    expect(rule).not.toBeNull();
    const clear = `transparent ${NUMBER_HOLE_CLEAR * 100}%`;
    for (const prop of ["-webkit-mask-image", "mask-image"]) {
      const decl = rule![1].match(new RegExp(`(?:^|[;\\s])${prop.replace(/-/g, "\\-")}:([^;]*);`));
      expect(decl, prop).not.toBeNull();
      expect(decl![1]).toMatch(
        /radial-gradient\(\s*var\(--hole-rx[^)]*\) var\(--hole-ry[^)]*\) at var\(--hole-x[^)]*\) var\(--hole-y/,
      );
      expect(decl![1]).toContain(clear);
    }
  });

  it("puts the flashes only in the masked layers, and the bed only on the tile", () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const blocks = [...bare.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].includes('data-style="glitter"'));
    const flashUsers = blocks.filter((m) => /--look-(flash|glints)/.test(m[2]));
    expect(flashUsers.length).toBe(3);
    for (const m of flashUsers) expect(m[1]).toMatch(/\.tile__look span/);
    const bed = blocks.find((m) => m[2].includes("--look-bed-a"));
    expect(bed![1].trim()).toBe('.look[data-style="glitter"]');
  });

  it("sizes the clear part of the hole to contain the number's box, corners and pad included", () => {
    const box = { left: 140, top: 300, width: 90, height: 120 };
    const pad = 9;
    const h = numberHole({ left: 100, top: 200 }, box, pad);
    expect(h.x).toBe(85);
    expect(h.y).toBe(160);
    const inClear = (dx: number, dy: number) =>
      (dx / (h.rx * NUMBER_HOLE_CLEAR)) ** 2 + (dy / (h.ry * NUMBER_HOLE_CLEAR)) ** 2;
    // Every corner of the padded box sits on or inside the clear ellipse ...
    expect(inClear(box.width / 2 + pad, box.height / 2 + pad)).toBeLessThanOrEqual(1 + 1e-9);
    // ... and not by accident: a box much bigger would not.
    expect(inClear(box.width / 2 + pad + 20, box.height / 2 + pad + 20)).toBeGreaterThan(1);
  });

  it("thresholds grain hard and paints it in sRGB (Fissure's mottling uses it)", () => {
    const svg = svgOf(grainDataUri("#123456", 0.62, 7));
    expect(svg).toContain("color-interpolation-filters='sRGB'");
    expect(svg).toContain("stitchTiles='stitch'");
    // alpha = 30 * noise - 30 * cut: transparent below the cut, solid just above.
    expect(svg).toMatch(/ 30 0 0 0 -18\.60'/);
    expect(svg).toContain("0 0 0 0 0.071 0 0 0 0 0.204 0 0 0 0 0.337");
  });

  it("builds facet tiles of turned squares in the given colours, wholly inside the tile", () => {
    const svg = svgOf(facetDataUri(61, 5, 120, ["#111111", "#eeeeee"], 0.4, 1.8));
    expect(svg).toContain("width='61' height='61'");
    const polys = svg.match(/<polygon points='[^']+' fill='[^']+'\/>/g) ?? [];
    expect(polys).toHaveLength(120);
    for (const p of polys) expect(p).toMatch(/fill='#(111111|eeeeee)'/);
    const nums = [...svg.matchAll(/points='([^']+)'/g)].flatMap((m) => m[1].split(/\s+/)).map(Number);
    expect(nums.length).toBe(120 * 8);
    for (const n of nums) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(61);
    }
  });

  it("bakes the same facets every time, so a re-render cannot reshuffle them", () => {
    const a = facetDataUri(97, 3, 40, ["#111111", "#eeeeee"], 0.4, 1.5);
    expect(facetDataUri(97, 3, 40, ["#111111", "#eeeeee"], 0.4, 1.5)).toBe(a);
    expect(facetDataUri(97, 4, 40, ["#111111", "#eeeeee"], 0.4, 1.5)).not.toBe(a);
  });

  it("builds star glints: halo, long star, short crossed star and a white core each", () => {
    const svg = svgOf(glintDataUri(173, 21, 4, "#ffffff"));
    expect(svg).toContain("width='173' height='173'");
    expect(svg.match(/<path /g)).toHaveLength(8);
    expect(svg.match(/rotate\(45 /g)).toHaveLength(4);
    expect(svg.match(/fill='url\(#h\)'/g)).toHaveLength(4);
  });

  it("supplies every image its CSS reads", () => {
    const l = resolveLook("purple-glitter", "#000");
    for (const v of ["--look-bed-a", "--look-bed-b", "--look-flash-a", "--look-flash-b", "--look-glints"]) {
      expect(l.vars[v]).toMatch(/^url\("data:image\/svg\+xml,/);
      expect(css).toContain(`var(${v})`);
    }
  });
});

describe("hearts", () => {
  it("is the one directional style so far, and draws seven hearts", () => {
    const l = resolveLook("red-hearts", "#000");
    expect(l.directional).toBe(true);
    expect(l.layers).toBe(7);
    expect(resolveLook("red-glitter", "#000").directional).toBe(false);
  });

  it("bakes the see-through alpha into the heart, leaving opacity free to fade", () => {
    const svg = svgOf(heartDataUri("#abcdef"));
    expect(svg).toContain("fill='#abcdef'");
    expect(svg).toContain(`fill-opacity='${HEART_ALPHA}'`);
    expect(HEART_ALPHA).toBeGreaterThan(0.3);
    expect(HEART_ALPHA).toBeLessThan(0.5);
  });

  it("paints light hearts where the seat can afford them", () => {
    for (const hue of ["gold", "magenta", "red", "purple"]) {
      const l = resolveLook(`${hue}-hearts`, "#000");
      const heart = heartInk(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
      expect(heart).not.toBe(l.vars["--look-lo"]);
      expect(l.paintedColours).toContain(heart);
    }
  });

  it("falls back to deep hearts where a light one would vanish", () => {
    for (const hue of ["blue", "green"]) {
      const l = resolveLook(`${hue}-hearts`, "#000");
      expect(heartInk(l.base, l.vars["--look-lo"], l.vars["--look-hi"])).toBe(l.vars["--look-lo"]);
    }
  });

  it("puts the heart colour in the shared heart image", () => {
    const l = resolveLook("gold-hearts", "#000");
    const heart = heartInk(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
    expect(svgOf(l.vars["--look-heart"])).toContain(`fill='${heart}'`);
  });
});

describe("foil", () => {
  it("shines in the brightest light the seat can afford, and paints it", () => {
    for (const hue of ["gold", "blue", "purple"]) {
      const l = resolveLook(`${hue}-foil`, "#000");
      const sheen = l.vars["--look-sheen"];
      expect(sheen).toBe(reachToward(l.vars["--look-hi"], "#ffffff", l.base));
      expect(l.paintedColours).toContain(sheen);
    }
  });

  it("shines white on gold, where lightening costs the black number nothing", () => {
    expect(resolveLook("gold-foil", "#000").vars["--look-sheen"]).toBe("#ffffff");
  });
});

describe("radiance", () => {
  it("draws its rays three quarters of the way to the seat's accent, and paints them", () => {
    for (const hue of ["gold", "blue", "magenta"]) {
      const l = resolveLook(`${hue}-radiance`, "#000");
      const accent = accentFor(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
      expect(l.vars["--look-ray"]).toBe(mixOklab(l.base, accent, 0.75));
      expect(l.paintedColours).toContain(l.vars["--look-ray"]);
    }
  });

  it("keeps gold's rays short of full white", () => {
    const ray = resolveLook("gold-radiance", "#000").vars["--look-ray"];
    expect(ray).not.toBe("#ffffff");
    expect(contrastRatio(ray, "#E4B33D")).toBeGreaterThan(1.3);
  });

  it("draws dark rays where light ones would vanish", () => {
    const l = resolveLook("green-radiance", "#000");
    expect(contrastRatio("#ffffff", l.vars["--look-ray"])).toBeGreaterThan(contrastRatio("#ffffff", l.base));
  });
});

describe("tartan", () => {
  it("weaves a crossing of two colours as their opaque OKLab midpoint", () => {
    const l = resolveLook("blue-tartan", "#000");
    const lo = l.vars["--look-lo"];
    const hi = l.vars["--look-hi"];
    const c = tartanCrossing(lo, hi, l.base);
    expect(c).toBe(mixOklab(lo, hi, 0.5));
    expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("leaves a thread crossing its own colour pure", () => {
    expect(tartanCrossing("#123456", "#123456", "#123456")).toBe("#123456");
  });

  it("paints every cell of one repeat, and every colour it uses is in paintedColours", () => {
    const l = resolveLook("red-tartan", "#000");
    const plaid = tartanDataUri(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
    const svg = svgOf(plaid.uri);
    expect(svg.match(/<rect /g)).toHaveLength(TARTAN_SETT.length ** 2);
    expect(plaid.size).toBe(TARTAN_SETT.reduce((n, [, w]) => n + w, 0));
    expect(l.vars["--look-sett"]).toBe(`${plaid.size}px`);
    // No alpha anywhere: a translucent crossing is what goes to mud.
    expect(svg).not.toMatch(/opacity/);
    for (const fill of svg.match(/fill='(#[0-9a-f]{6})'/g) ?? []) {
      expect(l.paintedColours).toContain(fill.slice(6, 13));
    }
    // Base, shadow, highlight, and the three crossings between them.
    expect(new Set(plaid.colours).size).toBe(6);
  });

  it("is static: a cloth needs no layers", () => {
    const l = resolveLook("red-tartan", "#000");
    expect(l.animated).toBe(false);
    expect(l.layers).toBe(0);
  });
});

describe("glitch", () => {
  // Photosensitivity and "does it show" both rest on numbers that live in
  // styles.css, so they are read back out of it rather than restated here.
  const layers = ["lkGlitch1", "lkGlitch2", "lkGlitch3", "lkGlitchScan"].map((name) => {
    const period = Number(css.match(new RegExp(`${name} calc\\(([\\d.]+)s`))?.[1]);
    const body = css.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    const stops = [...body.matchAll(/([\d.]+)%(?:, 100%)? \{ opacity: (\d); transform: ([^;]+); \}/g)].map((m) => ({
      t: (Number(m[1]) / 100) * period,
      on: m[2] === "1",
      pose: m[3],
    }));
    // Each stop holds until the next (steps), the last until the cycle ends.
    const spans = stops.map((s, i) => ({ ...s, end: i + 1 < stops.length ? stops[i + 1].t : period }));
    const torn = spans.filter((s) => s.on);
    return {
      name,
      period,
      spans,
      tornFor: torn.reduce((n, s) => n + s.end - s.t, 0),
      // Empty if the keyframes are missing, so each test fails on its own rather than the file.
      burst: (torn.length ? [torn[0].t, torn[torn.length - 1].end] : [0, 0]) as [number, number],
      isTorn: (t: number) => spans.some((s) => s.on && t >= s.t && t < s.end),
    };
  });

  it("runs three slices and the scanlines on one 8s cycle", () => {
    expect(layers.map((l) => l.period)).toEqual([8, 8, 8, 8]);
    expect(resolveLook("red-glitch", "#000").layers).toBe(4);
    for (const l of layers) expect(l.spans.length).toBeGreaterThanOrEqual(6);
  });

  it("is torn for most of a ~3s window, not a blink: at least 2s of a burst under 3.5s", () => {
    for (const l of layers) {
      expect(l.burst[1] - l.burst[0]).toBeLessThan(3.5);
      expect(l.tornFor).toBeGreaterThanOrEqual(2);
    }
  });

  it("then rests clean for at least 4s of the cycle", () => {
    const start = Math.min(...layers.map((l) => l.burst[0]));
    const end = Math.max(...layers.map((l) => l.burst[1]));
    expect(8 - (end - start)).toBeGreaterThanOrEqual(4);
  });

  it("changes each layer at most three times in any second", () => {
    for (const l of layers) {
      const changes = l.spans
        .filter((s, i) => {
          const prev = l.spans[(i + l.spans.length - 1) % l.spans.length];
          return s.on !== prev.on || s.pose !== prev.pose;
        })
        .map((s) => s.t);
      for (const c of changes) {
        const within = changes.filter((d) => {
          const gap = (((d - c) % l.period) + l.period) % l.period;
          return gap < 1;
        });
        expect(within.length).toBeLessThanOrEqual(3);
      }
    }
  });

  it("phases seats 2s apart, so no more than two seats are ever torn at once", () => {
    const at = [...css.matchAll(/data-style="glitch"\]:nth-child\(4n \+ (\d)\) \{ --glitch-at: calc\(-([\d.]+)s/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    expect(at).toEqual([
      [2, 2],
      [3, 4],
      [4, 6],
    ]);
    const offsets = [0, 2, 4, 6];
    for (let t = 0; t < 8; t += 0.05) {
      const torn = offsets.filter((o) => layers.some((l) => l.isTorn((t + o) % 8))).length;
      expect(torn).toBeLessThanOrEqual(2);
    }
  });

  it("splits each slice into a red ghost and a cyan ghost, all inside the clamp", () => {
    for (const hue of ["gold", "blue", "magenta", "red", "green", "purple"]) {
      const l = resolveLook(`${hue}-glitch`, "#000");
      const g = glitchInks(l.base, l.vars["--look-lo"]);
      expect(l.vars["--look-split-r"]).toBe(g.red);
      expect(l.vars["--look-split-c"]).toBe(g.cyan);
      expect(l.vars["--look-scan"]).toBe(g.scan);
      for (const c of [g.red, g.cyan, g.scan]) expect(l.paintedColours).toContain(c);
    }
    // The ghosts really are a red and a cyan, not two shades of the seat.
    const g = glitchInks(resolveLook("gold-glitch", "#000").base, resolveLook("gold-glitch", "#000").vars["--look-lo"]);
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    expect(rgb(g.red)[0]).toBeGreaterThan(rgb(g.cyan)[0]);
    expect(rgb(g.cyan)[2]).toBeGreaterThan(rgb(g.red)[2]);
    const slices = css.match(/data-style="glitch"\] \.tile__look-dir > span:nth-child\(-n \+ 3\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(slices).toContain("var(--look-split-r)");
    expect(slices).toContain("var(--look-split-c)");
  });

  it("rests torn, never blank, when calm, knocked out, reduced-motion or a swatch", () => {
    const rules = [...css.matchAll(/([^{}]*data-style="glitch"[^{}]*)\{([^{}]*)\}/g)].filter((m) =>
      /animation: none/.test(m[2]),
    );
    const sel = rules.map((m) => m[1]).join(" ");
    for (const s of [".app--still", ".tile--out", ".stylechip__art"]) expect(sel).toContain(s);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.look\[data-style="glitch"\]/);
    for (const m of rules) {
      expect(m[2]).toContain("opacity: 1");
      expect(m[2]).toContain("transform: var(--pose)");
    }
  });
});

describe("second colour", () => {
  const pairs: [string, string][] = [
    ["gold", "purple"],
    ["blue", "gold"],
    ["magenta", "green"],
    ["red", "blue"],
    ["green", "#ff8800"],
    ["purple", "#20c0a0"],
  ];

  it("gets a clamped ink of its own on every style that paints a feature in it", () => {
    for (const style of SECOND_FEATURE)
      for (const [a, b] of pairs) {
        const l = resolveLook(`${a}~${b}-${style}`, "#000");
        const two = secondInk(l.base, resolveLook(b, "#000").base, 1);
        expect(l.vars["--look-two"]).toBe(two);
        expect(l.paintedColours).toContain(two);
        const ink = textOn(l.base);
        for (const c of l.paintedColours) expect(contrastRatio(ink, c)).toBeGreaterThanOrEqual(3);
      }
  });

  it("keeps its own hue: red over blue stays red, not tan", () => {
    const two = resolveLook("blue~red-smoke", "#000").vars["--look-two"];
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(two.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(g + 40);
    expect(r).toBeGreaterThan(b + 40);
  });

  it("walks in from the base with the mix, landing on the base at 0", () => {
    const l = resolveLook("blue~gold@0-hearts", "#000");
    expect(l.vars["--look-two"]).toBe(l.base.toLowerCase());
  });

  it("leaves single-colour looks without any second-colour paint", () => {
    for (const style of SECOND_FEATURE) {
      const v = resolveLook(`blue-${style}`, "#000").vars;
      for (const k of ["--look-two", "--look-wisps", "--look-veins", "--look-heart-2"]) expect(v[k]).toBeUndefined();
    }
    const g = resolveLook("blue-glitter", "#000");
    const inks = glitterInks(g.base, g.vars["--look-lo"], g.vars["--look-hi"]);
    expect(g.vars["--look-flash-b"]).toBe(facetDataUri(127, 8, 290, inks.flash, 0.35, 1.2));
    expect(g.flashColours).toEqual(inks.flash);
  });

  it("smoke: wisps in the second colour, on a layer of their own", () => {
    const l = resolveLook("gold~purple-smoke", "#000");
    expect(l.layers).toBe(2);
    expect(svgOf(l.vars["--look-wisps"])).toContain(channels3(l.vars["--look-two"]));
    expect(svgOf(l.vars["--look-wisps"])).toContain(`tableValues='${WISP_TABLE}'`);
    expect(css).toMatch(/data-style="smoke"\] \.tile__look span:nth-child\(2\) \{\s*background-image: var\(--look-wisps, none\)/);
  });

  it("cut styles open as their survivor, colours kept (Drift/Nebula -> Lava, Marble -> Smoke)", () => {
    for (const [old, now] of [["drift", "lava"], ["nebula", "lava"], ["marble", "smoke"]]) {
      const was = resolveLook(`gold~purple@40-${old}`, "#000");
      const is = resolveLook(`gold~purple@40-${now}`, "#000");
      expect(was.id).toBe(is.id);
      expect(was.vars).toEqual(is.vars);
    }
  });

  it("glitter: second-colour facets in the bed and a fleck tile of its own behind the hole", () => {
    const l = resolveLook("red~blue-glitter", "#000");
    const two = l.vars["--look-two"];
    expect(svgOf(l.vars["--look-bed-a"])).toContain(`fill='${two}'`);
    const own = mixOklab(l.base, resolveLook("blue", "#000").base, 1);
    expect(svgOf(l.vars["--look-flash-b"])).toContain(`fill='${own}'`);
    expect(l.flashColours).toContain(own);
    expect(l.numberHole).toBe(true);
  });

  it("hearts: every other heart in the second colour, denser so the hue shows", () => {
    const l = resolveLook("gold~purple-hearts", "#000");
    const svg = svgOf(l.vars["--look-heart-2"]);
    expect(svg).toContain(`fill='${l.vars["--look-two"]}'`);
    expect(svg).toContain(`fill-opacity='${SECOND_HEART_ALPHA}'`);
    expect(SECOND_HEART_ALPHA).toBeGreaterThan(HEART_ALPHA);
    expect(css).toMatch(
      /data-style="hearts"\] \.tile__look-dir > span:nth-child\(2n\) \{\s*background-image: var\(--look-heart-2, var\(--look-heart\)\)/,
    );
  });

  it("foil: the second colour takes the second etch line", () => {
    const one = resolveLook("blue-foil", "#000");
    const l = resolveLook("blue~gold-foil", "#000");
    expect(l.vars["--look-etch-b"]).not.toBe(one.vars["--look-etch-b"]);
    expect(l.vars["--look-etch-b"]).toBe(mixOklab(l.base, l.vars["--look-two"], 0.65));
    expect(l.paintedColours).toContain(l.vars["--look-etch-b"]);
  });

  it("glitch: tear slices are cut from the second colour", () => {
    const slices = css.match(/data-style="glitch"\] \.tile__look-dir > span:nth-child\(-n \+ 3\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(slices).toMatch(/--tear-a: color-mix\(in srgb, var\(--look-two, var\(--look-hi\)\)/);
  });
});

describe("foil etch", () => {
  /** A colour painted at `alpha` over `base`, composited in sRGB as the browser does. */
  const over = (c: string, alpha: number, base: string) => {
    const ch = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [a, b] = [ch(c), ch(base)];
    return `#${a.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("")}`;
  };

  it("discriminates: the old 12% wash of lo all but vanished on blue", () => {
    const l = resolveLook("blue-foil", "#000");
    expect(contrastRatio(l.base, over(l.vars["--look-lo"], 0.12, l.base))).toBeLessThan(1.1);
  });

  it("stands every seat's deep line ETCH_CONTRAST off its base, blue included", () => {
    for (const hue of ["gold", "blue", "magenta", "red", "green", "purple"]) {
      const l = resolveLook(`${hue}-foil`, "#000");
      const e = foilEtch(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
      expect(l.vars["--look-etch-a"]).toBe(e.deep);
      expect(l.vars["--look-etch-b"]).toBe(e.light);
      // Gold's black number leaves its deep line little room; its light line carries the etch.
      const best = Math.max(contrastRatio(l.base, e.deep), contrastRatio(l.base, e.light));
      expect(best).toBeGreaterThanOrEqual(ETCH_CONTRAST - 0.01);
      expect(contrastRatio(l.base, e.light)).toBeGreaterThanOrEqual(1.08);
      for (const c of [e.deep, e.light]) expect(l.paintedColours).toContain(c);
    }
  });

  it("paints the etch opaque from those two colours", () => {
    const rule = css.match(/\.look\[data-style="foil"\] \{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(rule).toContain("var(--look-etch-a) 0 1px");
    expect(rule).toContain("var(--look-etch-b) 3px 4px");
    expect(rule).not.toContain("12%");
  });
});

describe("fissure", () => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const inksOf = (l: ReturnType<typeof resolveLook>) => fissureInks(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);

  it.each(["gold", "blue", "red", "green", "magenta", "purple"])(
    "frosts %s in near-identical tones of the seat's own colour, all inside the clamp",
    (hue) => {
      const l = resolveLook(`${hue}-fissure`, "#000");
      const inks = inksOf(l);
      const ink = textOn(l.base);
      expect(l.vars["--look-frost"]).toBe(inks.ground);
      // The frost keeps the seat's colour: far nearer it than to stone.
      expect(contrastRatio(inks.ground, l.base)).toBeLessThan(contrastRatio(stoneFor(l.base), l.base));
      for (const t of inks.tones) expect(contrastRatio(t, inks.ground)).toBeLessThan(1.4);
      for (const c of [inks.ground, inks.gap, inks.lip, inks.glint, ...inks.tones])
        expect(contrastRatio(ink, c)).toBeGreaterThanOrEqual(3.05);
    },
  );

  it("paints every colour of the break, so the contrast sweep holds them", () => {
    for (const hue of ["gold", "blue", "#20c0a0", "red~gold"]) {
      const l = resolveLook(`${hue}-fissure`, "#000");
      const inks = inksOf(l);
      expect(l.paintedColours).toEqual(
        expect.arrayContaining([inks.ground, inks.gap, inks.lip, inks.glint, ...inks.tones]),
      );
    }
  });

  it("breaks in straight segments only, the same way every time", () => {
    const a = shatter(11);
    expect(shatter(11)).toEqual(a);
    expect(shatter(12)).not.toEqual(a);
    for (const t of a.tiers) expect(t.d).toMatch(/^(M[\d. -]+L[\d. -]+)+$/);
    for (let i = 1; i < a.tiers.length; i++) expect(a.tiers[i].w).toBeLessThan(a.tiers[i - 1].w);
  });

  it("closes the cracks round large panes, and lets some neighbours merge into one plate", () => {
    const { shards } = shatter(11);
    expect(shards.length).toBe(9 * 5);
    for (const s of shards) expect(s.at.length).toBeGreaterThanOrEqual(5);
    expect(new Set(shards.map((s) => s.tone))).toEqual(new Set([0, 1, 2]));
  });

  // Fails if Fissure goes back to the shattered stone (dark gaps, a breathing glow).
  it("is Frost: seams lit on one side and shadowed on the other, no dark gap, a 12s light on the pane edges", () => {
    expect(LOOK_STYLES.find((s) => s.id === "fissure")?.layers).toBe(3);
    const l = resolveLook("blue-fissure", "#000");
    const inks = inksOf(l);
    expect(l.vars["--look-glow"]).toBeUndefined();
    const cracks = svgOf(l.vars["--look-cracks"]);
    expect(cracks).not.toContain("<filter");
    const lit = cracks.match(/<g transform='translate\(0\.7 0\.7\)'[^>]*>([\s\S]*?)<\/g>/)?.[1] ?? "";
    const shade = cracks.match(/<g transform='translate\(-0\.5 -0\.5\)'[^>]*>([\s\S]*?)<\/g>/)?.[1] ?? "";
    expect(lit).toContain(`stroke='${inks.lip}'`);
    expect(shade).toContain(`stroke='${inks.gap}'`);
    // Nothing is stroked in the seam itself: every stroke sits in one of the two nudged groups.
    const strokesIn = (s: string) => (s.match(/ stroke='/g) ?? []).length;
    expect(strokesIn(lit) + strokesIn(shade)).toBe(strokesIn(cracks));
    expect(strokesIn(lit)).toBeGreaterThan(0);
    // The light's path is every seam, masked over the moving band.
    expect(svgOf(l.vars["--look-path"])).toContain("<path d='M");
    const mask = bare.match(/\.look\[data-style="fissure"\] \.tile__look span:nth-child\(2\) \{([^}]*)\}/)?.[1] ?? "";
    expect(mask).toContain("mask-image: var(--look-path)");
    expect(bare).toMatch(/animation: lkFissure calc\(12s \/ var\(--look-speed, 1\)\)/);
  });

  it("moves only by transform, and rests without the light when calm, knocked out or reduced-motion", () => {
    const body = bare.match(/@keyframes lkFissure \{([\s\S]*?)\n\}/)?.[1] ?? "";
    const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
    expect(props.length).toBeGreaterThan(1);
    for (const p of props) expect(["transform", "opacity"]).toContain(p);
    const rules = [...bare.matchAll(/([^{}]*data-style="fissure"[^{}]*)\{([^{}]*)\}/g)];
    const still = rules.filter((m) => /animation: none/.test(m[2])).map((m) => m[1]).join(" ");
    for (const s of [".app--still", ".tile--out", "::before"]) expect(still).toContain(s);
    const dark = rules.filter((m) => /opacity: 0;/.test(m[2])).map((m) => m[1]).join(" ");
    for (const s of [".app--still", ".tile--out"]) expect(dark).toContain(s);
    expect(bare).toMatch(
      /prefers-reduced-motion: reduce\) \{\s*\.look\[data-style="fissure"\][^{]*\{\s*animation: none;\s*\}\s*\.look\[data-style="fissure"\] \.tile__look span:nth-child\(n \+ 2\) \{\s*opacity: 0;/,
    );
  });
});

describe("lightning", () => {
  it("strikes in the brightest bolt the seat can afford, over a storm it paints", () => {
    for (const hue of ["gold", "blue", "magenta", "#20c0a0"]) {
      const l = resolveLook(`${hue}-lightning`, "#000");
      const inks = lightningInks(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
      expect(inks.core).toBe(reachToward(l.vars["--look-hi"], "#ffffff", l.base));
      expect(inks.storm).toBe(stoneFor(l.base));
      expect(l.paintedColours).toEqual(expect.arrayContaining([inks.storm, inks.cloud, inks.core]));
    }
    expect(lightningInks("#E4B33D", "#000000", "#ffeeaa").core).toBe("#ffffff");
  });

  it("turns with its seat, so a bolt comes down from the top of its owner's view", () => {
    const l = resolveLook("blue-lightning", "#000");
    expect(l.directional).toBe(true);
    expect(l.layers).toBe(3);
  });

  it("forks a jagged trunk into thinner branches and twigs, the same every time", () => {
    const a = boltNetwork(3, [150, 0], [180, 300], 5);
    expect(boltNetwork(3, [150, 0], [180, 300], 5)).toEqual(a);
    expect(a.map((t) => t.w)).toEqual([1, 0.55, 0.3]);
    for (const t of a) expect(t.d).not.toBe("");
    // A trunk of 2^6 segments: jagged, not a straight line.
    expect(a[0].d.split("L")).toHaveLength(65);
  });

  it("bakes four different bolts in the second colour, each with its blur inside", () => {
    const l = resolveLook("blue~gold-lightning", "#000");
    const bolts = ["a", "b", "c", "d"].map((k) => l.vars[`--look-bolt-${k}`]);
    expect(new Set(bolts).size).toBe(4);
    const inks = lightningInks(l.base, l.vars["--look-lo"], l.vars["--look-hi"]);
    for (const b of bolts) {
      const svg = svgOf(b);
      expect(svg).toContain("<feGaussianBlur");
      expect(svg).toContain(`stroke='${l.vars["--look-hi"]}'`);
      expect(svg).toContain(`stroke='${inks.core}'`);
      expect(css).toContain(`var(--look-bolt-${["a", "b", "c", "d"][bolts.indexOf(b)]})`);
    }
  });

  // Photosensitivity rests on numbers in styles.css, read back out of it.
  const keyframes = (name: string) => {
    const body = css.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    return [...body.matchAll(/([\d.%, ]+)\{ opacity: ([\d.]+); \}/g)]
      .flatMap((m) => m[1].split(",").map((p) => ({ at: parseFloat(p) / 100, op: Number(m[2]) })))
      .sort((a, b) => a.at - b.at);
  };
  /** A flash: opacity jumping to near full from below half. */
  const onsets = (name: string) =>
    keyframes(name)
      .filter((s, i, all) => i > 0 && s.op >= 0.9 && all[i - 1].op < 0.5)
      .map((s) => s.at);
  const period = Number(css.match(/lkBoltA calc\(([\d.]+)s/)?.[1]);
  const delays = [0, ...[2, 3, 4, 5, 6].map((k) =>
    Number(css.match(new RegExp(`data-style="lightning"\\]:nth-child\\(6n \\+ ${k}\\) \\{ --bolt-at: calc\\(-([\\d.]+)s`))?.[1]),
  )];

  it("reads a 10s cycle, a re-strike on bolt A, one strike on B, and six seat offsets", () => {
    expect(period).toBe(10);
    expect(onsets("lkBoltA")).toHaveLength(2);
    expect(onsets("lkBoltB")).toHaveLength(1);
    expect(delays.every((d) => Number.isFinite(d))).toBe(true);
    expect(new Set(delays).size).toBe(6);
  });

  it("never puts more than three flashes in any second across six seats", () => {
    const flashes = delays
      .flatMap((d) => [...onsets("lkBoltA"), ...onsets("lkBoltB")].map((at) => (((at * period - d) % period) + period) % period))
      .sort((a, b) => a - b);
    expect(flashes).toHaveLength(18);
    for (const t of flashes) {
      const inWindow = flashes.filter((u) => (((u - t) % period) + period) % period < 1);
      expect(inWindow.length).toBeLessThanOrEqual(3);
    }
  });

  it("keeps long quiet gaps: each bolt is dark at least three quarters of its cycle", () => {
    for (const name of ["lkBoltA", "lkBoltB"]) {
      const lit = keyframes(name).filter((s) => s.op > 0);
      expect(Math.max(...lit.map((s) => s.at)) - Math.min(...lit.map((s) => s.at))).toBeLessThan(0.25);
    }
  });

  it("flashes the sky only with a bolt, never on its own", () => {
    const strikes = [...onsets("lkBoltA"), ...onsets("lkBoltB")];
    const sky = keyframes("lkSky").filter((s, i, all) => i > 0 && s.op > all[i - 1].op);
    for (const s of sky) expect(strikes).toContain(s.at);
  });

  it("holds still under reduced motion", () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.look\[data-style="lightning"\] \.tile__look-dir > span:nth-child\(n\) \{\s*animation: none;/,
    );
  });
});

describe("stained glass", () => {
  const hexes = (svg: string, attr: string) =>
    [...svg.matchAll(new RegExp(`${attr}='(#[0-9a-f]{6})'`, "gi"))].map((m) => m[1].toLowerCase());
  const hues = ["gold", "blue", "magenta", "red", "green", "purple"];
  const looks = [...hues, ...hues.flatMap((a) => hues.filter((b) => b !== a).map((b) => `${a}~${b}`)), "red~#ffd400@60"];

  it("is Tiffany glass: a dozen big panes in curved leading, not a cobblestone of small cells", () => {
    for (const id of ["red-stained", "magenta-stained", "gold~blue-stained"]) {
      const svg = svgOf(resolveLook(id, "#000").vars["--look-glass"]);
      const panes = [...svg.matchAll(/<path d='([^']*)' fill='url\(#g\d\)'\/>/g)].map((m) => m[1]);
      expect(panes).toHaveLength(12);
      expect(svg).not.toContain("<polygon");
      // Most pane edges are bent: cubic curves, not straight cuts.
      expect(panes.join("").split("C").length - 1).toBeGreaterThan(20);
    }
  });

  it("cuts the same panes every time, and never sets two panes of one glass side by side", () => {
    expect(tiffanyPanes(11)).toEqual(tiffanyPanes(11));
    const tones = tiffanyPanes(11).map((p) => p.tone);
    expect(new Set(tones)).toEqual(new Set([0, 1, 2, 3]));
    expect(tones.filter((t) => t === 2).length).toBeLessThanOrEqual(3);
  });

  it("paints every pane, its light and the leading from paintedColours", () => {
    for (const id of looks.map((l) => `${l}-stained`)) {
      const l = resolveLook(id, "#000");
      expect(l.styleId).toBe("stained");
      const svg = svgOf(l.vars["--look-glass"]);
      const used = [...hexes(svg, "stop-color"), ...hexes(svg, "stroke"), ...hexes(svg, "fill")];
      expect(used.length).toBeGreaterThan(12);
      for (const c of used) expect(l.paintedColours).toContain(c);
      expect(l.paintedColours).toContain(l.vars["--look-sheen"]);
    }
  });

  it("cuts every pane from lit jewel glass: no deep pane goes brown, and the light keeps its colour", () => {
    for (const id of looks) {
      const [a, b] = id.split("~");
      const own = resolveLook(a, "#000");
      const look = resolveLook(`${id}-stained`, "#000");
      const mixed = b ? mixOklab(own.base, resolveLook(b.split("@")[0], "#000").base, look.mix) : undefined;
      const ink = jewelInks(own.base, own.vars["--look-lo"], look.vars["--look-hi"], mixed);
      for (const g of [ink.own, ink.alt, ink.acc, ink.far]) {
        // Deep glass near orange is the wine-brown pane this rework removed.
        if (oklchOf(g.mid).l < 0.5) expect(brownDistance(g.mid), `${id} ${g.mid}`).toBeGreaterThan(0.1);
        // Under a white number the lit middle stays a jewel, not dusty mauve.
        if (textOn(own.base) === "#ffffff") expect(oklchOf(g.glow).c, `${id} ${g.glow}`).toBeGreaterThan(oklchOf(g.mid).c * 0.7);
      }
    }
  });

  it("darkens gold's leading only as far as the black number still reads; white-ink leading goes near-black", () => {
    const lead = (hue: string) => {
      const l = resolveLook(hue, "#000");
      return jewelInks(l.base, l.vars["--look-lo"], l.vars["--look-hi"]).leading;
    };
    expect(contrastRatio("#000000", lead("gold"))).toBeGreaterThanOrEqual(3.05);
    expect(contrastRatio("#000000", lead("gold"))).toBeLessThan(3.6);
    expect(contrastRatio("#ffffff", lead("blue"))).toBeGreaterThan(12);
  });

  it("moves only the light pools' transform and opacity, and rests them when calm", () => {
    for (const k of ["lkStainedA", "lkStainedB"]) {
      expect(css).toMatch(new RegExp(`animation: ${k} calc\\(\\d+s / var\\(--look-speed, 1\\)\\)`));
      const kf = css.match(new RegExp(`@keyframes ${k} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
      expect(kf).toMatch(/transform:/);
      expect(kf.replace(/transform:[^;]*;|opacity:[^;]*;|from|to|[{}\s]/g, "")).toBe("");
    }
    expect(css).toMatch(/\.app--still \.look\[data-style="stained"\][^{]*,\s*\.tile--out\.look\[data-style="stained"\][^{]*\{\s*animation: none;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.look\[data-style="stained"\] \.tile__look span:nth-child\(n\) \{\s*animation: none;/);
  });
});

describe("halftone", () => {
  it("is static, and prints only in base, the seat's own shadow and the highlight", () => {
    for (const id of ["red-halftone", "gold-halftone", "magenta~green-halftone"]) {
      const l = resolveLook(id, "#000");
      expect(l.animated).toBe(false);
      expect(l.layers).toBe(0);
      const svg = svgOf(l.vars["--look-halftone"]);
      const inks = new Set([...svg.matchAll(/(?:fill|stroke)='(#[0-9a-f]{6})'/gi)].map((m) => m[1]));
      expect(inks.size).toBe(3);
      for (const c of inks) expect(l.paintedColours).toContain(c);
      expect(inks).toContain(l.base);
      expect(inks).toContain(l.vars["--look-hi"]);
    }
  });

  it("grades each screen's dots from one side to the other on a whole-unit lattice", () => {
    const g = dotScreen("#123456", { size: 400, pitch: 14, angle: 45, r0: -3, r1: 9.5 });
    expect(g).toContain("stroke-dasharray='0 14'");
    const rows = [...g.matchAll(/d='M(-?\d+) (-?\d+)V(-?\d+)' stroke-width='([\d.]+)'/g)];
    expect(rows.length).toBeGreaterThan(20);
    for (const [, u, v0] of rows) {
      expect(Math.abs(Number(u) % 14)).toBe(0);
      expect(Math.abs(Number(v0) % 14)).toBe(0);
    }
    const widths = rows.map((m) => Number(m[4]));
    for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1]);
    // The light side is clean: rows too small to print are left out entirely.
    expect(widths[0]).toBeGreaterThanOrEqual(0.6);
    expect(widths[widths.length - 1]).toBeCloseTo(19, 0);
  });

  it("sets the highlight's screen at another angle and off register", () => {
    const svg = svgOf(resolveLook("blue-halftone", "#000").vars["--look-halftone"]);
    const turns = [...svg.matchAll(/translate\(([\d.]+) ([\d.]+)\) rotate\((\d+)\)/g)];
    expect(turns).toHaveLength(2);
    expect(turns[0][3]).not.toBe(turns[1][3]);
    expect(turns[0][1]).not.toBe(turns[1][1]);
  });
});

describe("embers", () => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  // Every rule (outside @keyframes) whose selector names the style.
  const rules = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /data-style="embers"/.test(m[1]));
  // One rule per ember: its own lane, phase and period.
  const embers = [...bare.matchAll(/\.look\[data-style="embers"\] \.tile__look-dir > span:nth-child\((\d+)\) \{([^}]*)\}/g)]
    .map((m) => ({
      child: Number(m[1]),
      v: Object.fromEntries([...m[2].matchAll(/(--[a-z0-9]+): ([^;]+);/g)].map((d) => [d[1], d[2].trim()])),
    }))
    .filter((e) => e.v["--x"] !== undefined);

  it("is directional and carries the number hole", () => {
    const l = resolveLook("red-embers", "#000");
    expect(l.directional).toBe(true);
    expect(l.numberHole).toBe(true);
  });

  // Gale: a field of 30-odd embers, one layer each. The old look was six
  // sparks on seven layers; a revert to it (or to carriers of several embers
  // that rise in clumps) fails here.
  it("gives every layer after the glow, the fire and the shimmer exactly one ember of its own", () => {
    const { layers } = resolveLook("red-embers", "#000");
    expect(embers.length).toBeGreaterThanOrEqual(30);
    expect(embers.map((e) => e.child)).toEqual(Array.from({ length: layers - 3 }, (_, i) => i + 4));
    // Nothing paints a baked image of several embers.
    expect(rules.filter((r) => /url\(|--look-e[fmn]\d/.test(r[2]))).toEqual([]);
  });

  it("spreads the embers: no shared lane or phase, the tile full on first paint, every height covered", () => {
    const xs = embers.map((e) => e.v["--x"]);
    const ats = embers.map((e) => Number(e.v["--at"]));
    expect(new Set(xs).size).toBe(xs.length);
    expect(new Set(ats).size).toBeGreaterThan(xs.length * 0.6);
    for (const at of ats) {
      expect(at).toBeLessThan(0);
      expect(at).toBeGreaterThan(-1);
    }
    expect(Math.min(...ats)).toBeLessThan(-0.85);
    expect(Math.max(...ats)).toBeGreaterThan(-0.15);
    // Several big near embers, and a range of sizes behind them.
    const sizes = embers.map((e) => parseFloat(e.v["--h"]));
    expect(sizes.filter((h) => h >= 12).length).toBeGreaterThanOrEqual(5);
    expect(Math.min(...sizes)).toBeLessThan(8);
    // Each climbs on its own path, period and sway.
    expect(new Set(embers.map((e) => e.v["--d"])).size).toBeGreaterThan(embers.length * 0.6);
    expect(new Set(embers.map((e) => e.v["--mv"])).size).toBeGreaterThanOrEqual(3);
  });

  it("masks the hole on the outer, unturned layer, dimming the embers behind the number by the seat's own allowance", () => {
    const rule = bare.match(/\.look\[data-style="embers"\] \.tile__look \{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/--hk: var\(--look-hole-band\);/);
    for (const prop of ["-webkit-mask-image", "mask-image"]) {
      const decl = rule![1].match(new RegExp(`(?:^|[;\\s])${prop.replace(/-/g, "\\-")}:([^;]*);`));
      expect(decl, prop).not.toBeNull();
      for (const v of ["--hole-x", "--hole-y", "--hw", "--hh"]) expect(decl![1]).toContain(`var(${v}`);
      expect(decl![1].match(/var\(--hk\)/g)).toHaveLength(4);
    }
    expect(rule![1]).toMatch(/--hw: calc\(var\(--hole-rx/);
    expect(rule![1]).toMatch(/--hh: calc\(var\(--hole-ry/);
    const dirMasks = rules.filter((m) => m[1].includes("tile__look-dir") && /(^|[;\s])(-webkit-)?mask-image/.test(m[2]) && !/nth-child\(3\)/.test(m[1]));
    expect(dirMasks).toEqual([]);
  });

  // The two bands add, so the number sees twice a band's alpha of the fire.
  const keepOf = (l: ReturnType<typeof resolveLook>) => 2 * Number(l.vars["--look-hole-band"].match(/rgba\(0, 0, 0, ([\d.]+)\)/)![1]);

  it.each(["gold", "blue", "magenta", "red", "green", "purple", "red~gold", "#20c0a0", "#ffffff", "#000000"])(
    "lets through behind the number on %s only as much fire as keeps it legible",
    (hue) => {
      const l = resolveLook(`${hue}-embers`, "#000");
      const ink = textOn(l.base);
      const keep = keepOf(l);
      expect(keep).toBeGreaterThanOrEqual(0);
      expect(keep).toBeLessThanOrEqual(0.5);
      for (const g of [l.vars["--look-coal"], l.vars["--look-deep"]]) {
        for (const c of l.flashColours) expect(contrastRatio(ink, composite(g, c, keep))).toBeGreaterThanOrEqual(3.05);
      }
    },
  );

  it("keeps the embers visible behind the number on dark seats -- the allowance is not just zero", () => {
    for (const hue of ["blue", "magenta", "red", "green", "purple"]) expect(keepOf(resolveLook(`${hue}-embers`, "#000"))).toBeGreaterThanOrEqual(0.4);
    // ... and the bar discriminates: a full-strength white core would sink a white number.
    const l = resolveLook("blue-embers", "#000");
    expect(contrastRatio("#ffffff", composite(l.vars["--look-coal"], FIRE.white, 1))).toBeLessThan(3);
    expect(emberHoleKeep(l.base, [l.vars["--look-coal"]], [FIRE.white])).toBeLessThan(1);
  });

  it("paints bright light on blue and green -- where accentFor would go dark -- and only behind the hole", () => {
    for (const hue of ["blue", "green"]) {
      const l = resolveLook(`${hue}-embers`, "#000");
      const ground = l.vars["--look-coal"];
      // Light, not shadow: the fire is far brighter than the ground.
      for (const c of [FIRE.white, FIRE.yellow, FIRE.orange]) {
        expect(contrastRatio(c, ground)).toBeGreaterThan(3);
        expect(l.flashColours).toContain(c);
        expect(l.paintedColours).not.toContain(c);
      }
      // ... and too bright for the white number, so the hole is load-bearing.
      expect(Math.min(...l.flashColours.map((c) => contrastRatio("#ffffff", c)))).toBeLessThan(3);
    }
  });

  it("burns darker and redder on a light ground, in a soot glow, so gold does not wash the embers out", () => {
    const gold = resolveLook("gold-embers", "#000");
    const blue = resolveLook("blue-embers", "#000");
    expect(textOn(gold.base)).not.toBe("#ffffff");
    expect(gold.vars["--look-spark-w"]).toBe(FIRE_ON_LIGHT.white);
    expect(blue.vars["--look-spark-w"]).toBe(FIRE.white);
    for (const k of ["w", "o", "d"]) {
      expect(contrastRatio("#000000", gold.vars[`--look-spark-${k}`])).toBeLessThan(contrastRatio("#000000", blue.vars[`--look-spark-${k}`]));
    }
    expect(gold.vars["--look-spark-mh"]).toBe(FIRE_ON_LIGHT.red);
    expect(blue.vars["--look-spark-mh"]).toBeUndefined();
    expect(gold.flashColours).toEqual(expect.arrayContaining(Object.values(FIRE_ON_LIGHT)));
  });

  it("deepens the ground on white-ink hues, and lists every clamped tone as painted", () => {
    for (const hue of ["blue", "green", "magenta", "red", "purple"]) {
      for (const [st, v] of [["aurora", "--look-night"], ["embers", "--look-coal"]]) {
        const l = resolveLook(`${hue}-${st}`, "#000");
        expect(contrastRatio("#ffffff", l.vars[v])).toBeGreaterThan(contrastRatio("#ffffff", l.base) + 3);
        expect(l.paintedColours).toContain(l.vars[v]);
      }
    }
    for (const hue of ["gold", "blue", "red~gold"]) {
      const l = resolveLook(`${hue}-embers`, "#000");
      for (const v of ["--look-coal", "--look-deep", "--look-dim", "--look-ember", "--look-ember2"]) expect(l.paintedColours).toContain(l.vars[v]);
    }
  });

  it("gives Embers' second colour to the second glow and keeps the first glow the seat's", () => {
    const base = resolveLook("red", "#000").base;
    const blue = resolveLook("blue", "#000").base;
    const one = emberInks(base, undefined, 1);
    const two = emberInks(base, blue, 1);
    expect(two.ember).toBe(one.ember);
    expect(two.ember2).not.toBe(one.ember2);
  });

  it("supplies every variable its CSS reads without a fallback", () => {
    const used = new Set(rules.flatMap((r) => [...r[2].matchAll(/var\((--look-[a-z0-9-]+)\)/g)].map((m) => m[1])));
    expect(used.size).toBeGreaterThan(8);
    for (const hue of ["purple", "gold"]) {
      const l = resolveLook(`${hue}-embers`, "#000");
      for (const v of used) expect(l.vars[v], `${hue} ${v}`).toBeDefined();
    }
    expect(svgOf(resolveLook("purple-embers", "#000").vars["--look-haze"])).toContain("stitchTiles='stitch'");
  });

  it("moves only on the compositor: transform, translate, rotate, scale and opacity", () => {
    const names = [...bare.matchAll(/@keyframes (lkEmber\w+)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThanOrEqual(10);
    for (const n of names) {
      const body = bare.match(new RegExp(`@keyframes ${n} \\{([\\s\\S]*?)\\n\\}`))?.[1];
      expect(body, n).toBeTruthy();
      const props = [...body!.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.length).toBeGreaterThan(1);
      for (const p of props) expect(["transform", "translate", "rotate", "scale", "opacity"]).toContain(p);
    }
    // Every animated duration follows the look speed.
    for (const r of rules.filter((m) => /animation:/.test(m[2]) && !/animation: none/.test(m[2]))) {
      const anims = r[2].split(/animation:/)[1].split(/,\s*\n/);
      for (const a of anims) expect(a).toContain("var(--look-speed, 1)");
    }
  });

  it("honours calm, a knocked-out seat and reduced motion", () => {
    const reduced = [...bare.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join("");
    expect(bare).toContain(`.app--still .look[data-style="embers"] .tile__look-dir > span:nth-child(n)`);
    expect(bare).toContain(`.tile--out.look[data-style="embers"] .tile__look-dir > span:nth-child(n)`);
    expect(reduced).toContain(`.look[data-style="embers"] .tile__look-dir > span:nth-child(n)`);
    // At rest the embers hang scattered up their climbs, not all at the fire.
    expect(reduced).toMatch(/span:nth-child\(n \+ 4\) \{\s*transform: translate\([^;]*var\(--p\)/);
    const rests = embers.map((e) => Number(e.v["--p"]));
    expect(Math.max(...rests) - Math.min(...rests)).toBeGreaterThan(0.6);
  });
});

describe("the night skies: aurora, borealis and ribbons", () => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const SKIES = ["aurora", "borealis", "ribbons"] as const;
  const images: Record<(typeof SKIES)[number], string[]> = {
    aurora: ["--look-curtain-far", "--look-curtain-near", "--look-rays", "--look-rays-2"],
    borealis: ["--look-arc-2", "--look-arc", "--look-knots", "--look-knots-2"],
    ribbons: ["--look-stars", "--look-stars-2", "--look-ribbon-a", "--look-ribbon-b", "--look-ribbon-c"],
  };
  /** Every declaration block whose selector names the style. */
  const rulesFor = (st: string) =>
    [...bare.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].includes(`[data-style="${st}"]`));
  /** A sheet's bright lower border, as [x, y] points. */
  const hemOf = (svg: string) =>
    svg
      .match(/<path d='M([^']+)' fill='none' stroke='[^']+' stroke-width='1\.8'/)![1]
      .split("L")
      .map((p) => p.split(" ").map(Number) as [number, number]);

  it("sit together in Soft motion, turn with the seat and need no hole", () => {
    const soft = STYLE_GROUPS.find((g) => g.name === "Soft motion")!.ids;
    const at = soft.indexOf("aurora");
    expect(at).toBeGreaterThanOrEqual(0);
    expect(soft.slice(at, at + 3)).toEqual([...SKIES]);
    for (const st of SKIES) {
      expect(SECOND_FEATURE.has(st)).toBe(true);
      const l = resolveLook(`blue-${st}`, "#000");
      expect(l.directional).toBe(true);
      expect(l.numberHole).toBe(false);
      expect(l.flashColours).toEqual([]);
      expect(l.layers).toBe(images[st].length);
      const own = rulesFor(st).map((m) => m[2]).join("");
      for (const v of images[st]) {
        expect(l.vars[v], `${st} ${v}`).toMatch(/^url\("data:image\/svg\+xml,/);
        expect(own, `${st} reads ${v}`).toContain(`var(${v})`);
      }
    }
  });

  it("keeps `aurora` the curtains: saved looks carry that id", () => {
    const l = resolveLook("blue-aurora", "#000");
    expect(l.name).toBe("Blue aurora");
    for (const v of images.aurora) expect(l.vars[v], v).toBeDefined();
    // Not the retired holed curtains, nor either of the other skies.
    for (const v of ["--look-curtain-a", "--look-curtain-b", ...images.borealis, ...images.ribbons]) {
      expect(l.vars[v], v).toBeUndefined();
    }
    const own = rulesFor("aurora").map((m) => m[2]).join("");
    expect(own).toContain("var(--look-curtain-near)");
    expect(own).not.toMatch(/var\(--look-(arc|ribbon|stars)/);
  });

  it("aurora: soft irregular rays rising off a folded hem, never strips, and two flicker layers", () => {
    const l = resolveLook("green-aurora", "#000");
    const near = svgOf(l.vars["--look-curtain-near"]);
    expect(near).not.toContain("<rect");
    expect(near).toContain("feTurbulence");
    const ys = hemOf(near).map(([, y]) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(20);
    const [r1, r2] = [svgOf(l.vars["--look-rays"]), svgOf(l.vars["--look-rays-2"])];
    expect(r1).not.toBe(r2);
    // Rays only: no hem line of their own.
    for (const r of [r1, r2]) expect(r).not.toContain("stroke-width='1.8'");
  });

  it("borealis: one arch from horizon to horizon whose ends fade out, with light moving along it", () => {
    const l = resolveLook("blue-borealis", "#000");
    const arc = svgOf(l.vars["--look-arc"]);
    const hem = hemOf(arc).filter(([x]) => x >= 0 && x <= 600);
    const mid = hem[Math.floor(hem.length / 2)][1];
    // An arch: the middle stands well above both ends (y grows downward).
    expect(hem[0][1] - mid).toBeGreaterThan(100);
    expect(hem[hem.length - 1][1] - mid).toBeGreaterThan(100);
    const stops = [...arc.matchAll(/stop-opacity='([\d.]+)'/g)].map((m) => Number(m[1]));
    expect(stops[0]).toBe(0);
    expect(stops[40]).toBe(0);
    // The knots are bright stretches of the same arch, by different patterns.
    expect(hemOf(svgOf(l.vars["--look-knots"]))).toEqual(hemOf(arc));
    expect(l.vars["--look-knots"]).not.toBe(l.vars["--look-knots-2"]);
  });

  it("ribbons: ribbons that tile seamlessly over stars, with no noise to rasterise", () => {
    const l = resolveLook("blue-ribbons", "#000");
    for (const v of ["--look-ribbon-a", "--look-ribbon-b", "--look-ribbon-c"]) {
      const svg = svgOf(l.vars[v]);
      expect(svg).toContain("spreadMethod='repeat'");
      expect(svg).not.toContain("feTurbulence");
      const y = new Map(hemOf(svg));
      expect(Math.abs(y.get(0)! - y.get(480)!)).toBeLessThan(0.15);
    }
    expect(svgOf(l.vars["--look-stars"])).toContain("<circle");
  });

  it("give the second colour a layer of its own, and let it in only as far as the mix", () => {
    const own = { aurora: "--look-curtain-near", borealis: "--look-arc", ribbons: "--look-ribbon-a" };
    const second = { aurora: "--look-curtain-far", borealis: "--look-arc-2", ribbons: "--look-ribbon-b" };
    for (const st of SKIES) {
      const one = resolveLook(`blue-${st}`, "#000").vars;
      const two = resolveLook(`blue~red-${st}`, "#000").vars;
      expect(two[own[st]]).toBe(one[own[st]]);
      expect(two[second[st]]).not.toBe(one[second[st]]);
      const none = resolveLook(`blue~red@0-${st}`, "#000").vars;
      for (const v of images[st]) expect(none[v], `${st} ${v}`).toBe(one[v]);
    }
  });

  it("paint every colour in their images from the clamped, painted list", () => {
    for (const hue of ["gold", "blue", "magenta", "red", "green", "purple", "blue~gold", "gold~purple"]) {
      for (const st of SKIES) {
        const l = resolveLook(`${hue}-${st}`, "#000");
        for (const v of images[st]) {
          const hexes = [...svgOf(l.vars[v]).matchAll(/(?:stop-color|fill|stroke)='(#[0-9a-f]{6})'/gi)];
          expect(hexes.length).toBeGreaterThan(0);
          for (const m of hexes) expect(l.paintedColours, `${hue} ${st} ${v}`).toContain(m[1]);
        }
      }
    }
  });

  it("move only by transform and opacity, all at --look-speed", () => {
    const names = ["lkAurDrift", "lkAurHang", "lkAurFlicker", "lkAurBLean", "lkAurBLean2", "lkAurBreathe", "lkAurKnot", "lkAurSwell", "lkAurTwinkle"];
    for (const n of names) {
      const body = bare.match(new RegExp(`@keyframes ${n} \\{([\\s\\S]*?)\\n\\}`))?.[1];
      expect(body, n).toBeTruthy();
      for (const m of body!.matchAll(/([a-z-]+):/g)) expect(["translate", "scale", "rotate", "opacity"]).toContain(m[1]);
    }
    for (const st of SKIES) {
      const anims = rulesFor(st)
        .flatMap((m) => [...m[2].matchAll(/animation(?:-duration)?:([^;]*);/g)].map((a) => a[1]))
        .filter((a) => !/none/.test(a));
      expect(anims.length, st).toBeGreaterThan(0);
      for (const a of anims) expect(a).toContain("var(--look-speed, 1)");
    }
  });

  it("honour calm, a knocked-out seat and reduced motion", () => {
    const reduced = [...bare.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join("");
    for (const st of SKIES) {
      expect(bare).toContain(`.app--still .look[data-style="${st}"] .tile__look-dir > span:nth-child(n)`);
      expect(bare).toContain(`.tile--out.look[data-style="${st}"] .tile__look-dir > span:nth-child(n)`);
      expect(reduced).toContain(`.look[data-style="${st}"] .tile__look-dir > span:nth-child(n)`);
    }
  });
});
