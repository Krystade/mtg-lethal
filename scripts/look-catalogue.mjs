// Screenshot every look style on a real 4-player board at iPhone 13 mini size
// (WebKit), two frames apart so animated styles show their motion, plus a
// two-colour variant. Usage: node scripts/look-catalogue.mjs <base> <outdir> [styles]
import { webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const BASE = process.argv[2] || "http://localhost:5191/mtg-lethal/";
const OUT = process.argv[3] || "screenshots/looks";
mkdirSync(OUT, { recursive: true });
const b = await webkit.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(400);
const styles = process.argv[4]
  ? process.argv[4].split(",")
  : await page.evaluate(async () => (await import("/mtg-lethal/src/layout/looks.ts")).LOOK_STYLES.map((s) => s.id));
await page.evaluate(() => window.__store.getState().newGame({ playerCount: 4, startingLife: 40 }));
await page.waitForTimeout(300);
const hues = ["gold", "blue", "magenta", "red"];
for (const st of styles) {
  await page.evaluate(({ st, hues }) => {
    const s = window.__store.getState();
    const two = ["purple", "gold", "green", "blue"];
    s.game.players.forEach((p, i) => s.setPlayerLook(p.id, i < 2 ? `${hues[i]}-${st}` : `${hues[i]}~${two[i]}-${st}`));
  }, { st, hues });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${st}-a.png` });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${st}-b.png` });
  console.log("shot", st);
}
await b.close();
