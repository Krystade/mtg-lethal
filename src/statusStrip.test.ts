import { describe, expect, it } from "vitest";
// iOS 26 frosts the top of a home-screen app unless WebKit finds a fixed box
// at the top centre that it can take a solid colour from (see the comment in
// index.html and github.com/rexdotsh/ios-pwa-top-blur, "WebKit's rules").
// The player tiles don't qualify, so index.html ships an invisible
// .status-strip. These checks fail if it goes or stops qualifying.
// Files are read through a Node import tsc does not resolve (as in
// lookStyles.test.ts).
const fsName = "node:fs" as string;
const nodeFs: { readFileSync(path: string, encoding: string): string } = await import(/* @vite-ignore */ fsName);
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const html = nodeFs.readFileSync(`${cwd}/index.html`, "utf8");
const css = nodeFs.readFileSync(`${cwd}/src/styles.css`, "utf8");

const live = html.replace(/<!--[\s\S]*?-->/g, "");
const doc = new DOMParser().parseFromString(live, "text/html");

/** Declarations of the `.status-strip` rule in index.html's inline <style>. */
function stripRule(): Record<string, string> {
  const styles = [...doc.querySelectorAll("style")].map((s) => s.textContent ?? "").join("\n");
  const body = styles.match(/\.status-strip\s*\{([^}]*)\}/)?.[1];
  if (!body) return {};
  const out: Record<string, string> = {};
  for (const decl of body.split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
  }
  return out;
}

describe("iOS 26 top-blur guard", () => {
  it("has no translucent status-bar tag (it puts the page under the bar, where the blur can't be removed)", () => {
    const tag = doc.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    expect(tag?.getAttribute("content") ?? "none").not.toBe("black-translucent");
  });

  it("keeps viewport-fit=cover", () => {
    expect(doc.querySelector('meta[name="viewport"]')?.getAttribute("content")).toContain("viewport-fit=cover");
  });

  it("ships the strip in the HTML, ahead of the app, hidden from screen readers", () => {
    const strip = doc.body.firstElementChild;
    expect(strip?.classList.contains("status-strip")).toBe(true);
    expect(strip?.getAttribute("aria-hidden")).toBe("true");
    expect(strip?.childNodes.length).toBe(0); // no text: background-clip:text then paints nothing
  });

  it("is fixed to the top edge, full width, on top of everything", () => {
    const r = stripRule();
    expect(r.position).toBe("fixed");
    expect(r.top).toBe("0");
    expect(r.left).toBe("0");
    expect(r.right).toBe("0");
    expect(r.width).toBeUndefined();
    expect(Number(r["z-index"])).toBeGreaterThan(
      Math.max(...[...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => Number(m[1]))),
    );
  });

  it("is taller than 10px, so WebKit reads its colour from CSS and it reaches the 4px hit point", () => {
    const h = stripRule().height?.match(/^(\d+(?:\.\d+)?)px$/);
    expect(h).toBeTruthy();
    expect(Number(h![1])).toBeGreaterThan(10);
    // Overlays keep 12px off the top edge; a taller strip would sit over them.
    expect(Number(h![1])).toBeLessThanOrEqual(12);
  });

  it("declares the board's black but paints nothing and lets taps through", () => {
    const r = stripRule();
    expect(r["pointer-events"]).toBe("none");
    expect(r["background-clip"]).toBe("text");
    expect(r["-webkit-background-clip"]).toBe("text");
    expect(r["background-color"]).toBe("var(--bg, #000)");
    expect(css).toMatch(/--bg:\s*#000;/);
    expect(doc.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe("#000000");
  });

  it("has nothing that makes WebKit skip it or fall back to the page colour", () => {
    const r = stripRule();
    expect(r.opacity).toBeUndefined();
    expect(r.visibility).toBeUndefined();
    expect(r.display).toBeUndefined();
    expect(r["backdrop-filter"]).toBeUndefined();
    expect(r["-webkit-backdrop-filter"]).toBeUndefined();
    expect(r.transform).toBeUndefined();
  });
});
