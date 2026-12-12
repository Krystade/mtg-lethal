import { describe, expect, it } from "vitest";
// The tile's look, read from styles.css (jsdom applies no stylesheet). Files
// are read through a Node import tsc does not resolve (as in lookStyles.test.ts).
const fsName = "node:fs" as string;
const nodeFs: { readFileSync(path: string, encoding: string): string } = await import(/* @vite-ignore */ fsName);
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const css = nodeFs.readFileSync(`${cwd}/src/styles.css`, "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");

/** The body of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = css.match(new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`no rule ${selector}`);
  return m[1];
}
const cqmin = (s: string) => Number(s.match(/clamp\(3rem,\s*([\d.]+)cqmin/)?.[1]);

describe("bigger life number (D1 C)", () => {
  it("is 1.5x the old 38cqmin and keeps the counter-aware height cap", () => {
    const life = rule(".tile__life");
    expect(cqmin(life)).toBe(57);
    expect(life).toMatch(/font-size:\s*min\(\s*var\(--life-fs\),\s*calc\(\(var\(--lh, 100cqh\) - var\(--tcount-h, 0px\)\) \* 0\.62\)/);
  });

  it("steps three- and four-character totals down so they stay between the glyphs", () => {
    expect(cqmin(rule('.tile__life[data-len="3"]'))).toBe(42);
    expect(cqmin(rule('.tile__life[data-len="4"]'))).toBe(33);
  });

  it("puts DEAD and WINS just above the number's ink, not at a fixed 13%", () => {
    for (const sel of [".tile__skull", ".tile__winner"]) {
      expect(rule(sel)).toMatch(/top:\s*var\(--badge-top\)/);
      expect(rule(sel)).toMatch(/height:\s*26px/);
    }
    const badge = rule(".tile__skull,\n.tile__winner");
    expect(badge).toContain("57cqmin");
    expect(badge).toMatch(/0\.34 \*/);
    expect(badge).toMatch(/32px/);
  });
});

describe("centre hex rim (C1)", () => {
  it("draws its rim inside the clip (an SVG stroke), not as a box-shadow the clip cuts away", () => {
    const hex = rule(".center__hex");
    expect(hex).toMatch(/clip-path:\s*polygon/);
    expect(hex).not.toMatch(/box-shadow/);
    const svg = decodeURIComponent(hex.match(/url\("data:image\/svg\+xml,([^"]*)"\)/)?.[1] ?? "");
    const alpha = Number(svg.match(/stroke='rgba\(255,255,255,([\d.]+)\)'/)?.[1]);
    expect(alpha).toBeGreaterThanOrEqual(0.3);
    expect(svg).toMatch(/fill='#0a0a0a'/);
  });
});

describe("life-change feedback (D3 A)", () => {
  it("is plain text in the number's face: no chip, no ring", () => {
    const swing = rule(".tile__swing");
    expect(swing).toMatch(/background:\s*none/);
    expect(swing).toMatch(/border:\s*none/);
    expect(swing).not.toMatch(/box-shadow|border-radius/);
    expect(swing).toMatch(/font:\s*inherit/);
    expect(swing).toMatch(/font-size:\s*0\.36em/);
    expect(css).not.toMatch(/\.tile__swing--(up|down)|\.tile__swing-undo/);
  });

  it("shades the pressed half without taking taps", () => {
    const press = rule(".tile__press");
    expect(press).toMatch(/width:\s*50%/);
    expect(press).toMatch(/pointer-events:\s*none/);
    expect(press).toMatch(/background:\s*rgba\(0, 0, 0, 0\.2\)/);
  });
});
