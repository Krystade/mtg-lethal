// Every overlay box stays inside the safe area plus a margin, upright and
// rotated, on an iPhone 13 mini sized screen (portrait and landscape).
// Headless WebKit has no notch, so the 13 mini's insets are injected through
// the --safe-* vars the CSS reads env() into (the board padding reads them too).
import { webkit } from "@playwright/test";
const BASE = process.argv[2] || "http://localhost:5191/mtg-lethal/";
const SHOTS = process.argv[3];
const EDGE = 12;
const MODES = [
  // No status-bar-style tag (see index.html): the home-screen app starts below
  // an opaque status bar, so portrait is 762 tall with no top inset.
  { name: "portrait", w: 375, h: 762, safe: { t: 0, r: 0, b: 34, l: 0 } },
  { name: "landscape", w: 812, h: 375, safe: { t: 0, r: 50, b: 21, l: 50 } },
];
const b = await webkit.launch();
let bad = 0, checked = 0;
for (const mode of MODES) {
  const ctx = await b.newContext({ viewport: { width: mode.w, height: mode.h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
  const s = mode.safe;
  await page.addStyleTag({ content: `:root{--safe-t:${s.t}px;--safe-r:${s.r}px;--safe-b:${s.b}px;--safe-l:${s.l}px}` });
  const lim = { l: s.l + EDGE, t: s.t + EDGE, r: mode.w - s.r - EDGE, b: mode.h - s.b - EDGE };
  const check = async (label, sel, sides = "tlrb") => {
    const r = await page.evaluate((sel) => {
      const e = document.querySelector(sel); if (!e) return null;
      const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom };
    }, sel);
    checked++;
    const fails = [];
    if (!r) fails.push("missing");
    else {
      if (sides.includes("l") && r.l < lim.l - 0.5) fails.push(`left ${r.l.toFixed(0)}<${lim.l}`);
      if (sides.includes("t") && r.t < lim.t - 0.5) fails.push(`top ${r.t.toFixed(0)}<${lim.t}`);
      if (sides.includes("r") && r.r > lim.r + 0.5) fails.push(`right ${r.r.toFixed(0)}>${lim.r}`);
      if (sides.includes("b") && r.b > lim.b + 0.5) fails.push(`bottom ${r.b.toFixed(0)}>${lim.b}`);
    }
    if (fails.length) { bad++; console.log(`BAD ${mode.name} ${label}: ${fails.join(", ")}`); }
    if (fails.length && SHOTS) await page.screenshot({ path: `${SHOTS}/${mode.name}-${label.replace(/\W+/g, "_")}.png` });
  };
  const esc = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(250); };

  for (const pod of [2, 3, 4, 5, 6]) {
    await page.evaluate((n) => window.__store.getState().newGame({ playerCount: n, startingLife: 40 }), pod);
    await page.waitForTimeout(200);
    // The board itself must sit inside the safe area (no margin: tiles may run
    // to the inset line, never under the home bar or a notch).
    {
      const r = await page.evaluate(() => { const b = document.querySelector(".board").getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; });
      const f = [];
      if (r.l < s.l - 0.5) f.push(`left ${r.l.toFixed(0)}<${s.l}`);
      if (r.t < s.t - 0.5) f.push(`top ${r.t.toFixed(0)}<${s.t}`);
      if (r.r > mode.w - s.r + 0.5) f.push(`right ${r.r.toFixed(0)}>${mode.w - s.r}`);
      if (r.b > mode.h - s.b + 0.5) f.push(`bottom ${r.b.toFixed(0)}>${mode.h - s.b}`);
      checked++;
      if (f.length) { bad++; console.log(`BAD ${mode.name} ${pod}p board: ${f.join(", ")}`); }
    }
    const n = await page.locator(".tile__more").count();
    for (let i = 0; i < n; i++) {
      await page.locator(".tile__more").nth(i).click({ force: true }); await page.waitForTimeout(300);
      await page.locator(".disclose").click({ force: true }); await page.waitForTimeout(500);
      // two-colour look = tallest picker
      const chips = page.locator(".stylechip"); if ((await chips.count()) > 2) await chips.nth(2).click({ force: true });
      await page.waitForTimeout(300);
      await check(`${pod}p seat${i} panel`, ".panel");
      await check(`${pod}p seat${i} close`, ".panel__x");
      await esc();
    }
  }
  // Menu sheet (bottom-anchored: only the top edge matters beyond the sides)
  await page.evaluate(() => window.__store.getState().newGame({ playerCount: 4, startingLife: 40 }));
  await page.waitForTimeout(200);
  const rows = ["Dice", "Game log", "Settings", "New game", "First player", "Pass the time"];
  for (const name of rows) {
    await page.locator('[aria-label="menu"]').click({ force: true }); await page.waitForTimeout(350);
    if (name === "Dice") await check("menu sheet", ".sheet", "tlr");
    const row = page.locator(".cmenu__tile", { hasText: new RegExp(name, "i") }).first();
    if (!(await row.count())) { console.log(`skip ${name}: no row`); await esc(); continue; }
    await row.click({ force: true }); await page.waitForTimeout(400);
    await check(name, ".panel");
    await esc(); await esc();
  }
  await ctx.close();
}
console.log(bad ? `FAIL ${bad}/${checked}` : `PASS ${checked} boxes`);
await b.close(); process.exit(bad ? 1 : 0);
