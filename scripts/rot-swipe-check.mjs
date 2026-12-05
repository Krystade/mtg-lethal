// Rotated detail panel scrolls with an up/down swipe on screen, and a swipe
// that starts on a colour dot does not pick it.
import { webkit } from "@playwright/test";
const BASE = process.argv[2] || "http://localhost:5191/mtg-lethal/";
const b = await webkit.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
await page.evaluate(() => window.__store.getState().newGame({ playerCount: 4, startingLife: 40 }));
await page.waitForTimeout(200);
await page.locator(".tile__more").nth(0).click({ force: true }); await page.waitForTimeout(250);
await page.locator(".disclose").click({ force: true }); await page.waitForTimeout(500);
const swipe = (from, dx, dy) => page.evaluate(([sel, dx, dy]) => {
  const t = document.querySelector(sel); const r = t.getBoundingClientRect();
  const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
  const fire = (type, x, y) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: y, isPrimary: true }));
  fire("pointerdown", x0, y0);
  for (let i = 1; i <= 10; i++) fire("pointermove", x0 + dx * i / 10, y0 + dy * i / 10);
  fire("pointerup", x0 + dx, y0 + dy);
  t.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}, [from, dx, dy]);
const st = () => page.evaluate(() => document.querySelector(".panel__body").scrollTop);
const look = () => page.evaluate(() => window.__store.getState().game.players[0].look ?? null);
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? "OK " : "BAD"} ${name} ${info}`); };
await page.evaluate(() => (document.querySelector(".panel__body").scrollTop = 0));
let s0 = await st(); const l0 = await look();
await swipe(".huedot:nth-child(4)", 0, -200); await page.waitForTimeout(800);
let s1 = await st();
check("screen swipe up scrolls down", s1 > s0 + 100, `${s0}->${s1}`);
check("swipe on dot didn't pick it", JSON.stringify(await look()) === JSON.stringify(l0), "");
await swipe(".panel__body", 0, 150); await page.waitForTimeout(800);
const s2 = await st();
check("screen swipe down scrolls back", s2 < s1 - 80, `${s1}->${s2}`);
// The seat at rotation 90 reads its own "up" as screen-right; both directions must move.
await page.evaluate(() => (document.querySelector(".panel__body").scrollTop = 200));
await swipe(".panel__body", 150, 0); await page.waitForTimeout(800);
const s3 = await st();
check("sideways swipe still scrolls", s3 !== 200, `200->${s3}`);
// Plain tap still picks a colour.
await page.locator(".huedot").nth(3).click({ force: true }); await page.waitForTimeout(150);
check("tap still picks", JSON.stringify(await look()) !== JSON.stringify(l0), JSON.stringify(await look()));
console.log(bad ? `FAIL ${bad}` : "PASS");
await b.close(); process.exit(bad ? 1 : 0);
