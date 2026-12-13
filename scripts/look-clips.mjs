// Record ~3 s clips of chosen look styles (WebKit, 13 mini). Default 3 players so one seat is upright; PLAYERS=n to change.
// Usage: node scripts/look-clips.mjs <base> <outdir> drift,lava,...
import { webkit } from "@playwright/test";
import { renameSync } from "node:fs";
const [BASE, OUT] = [process.argv[2], process.argv[3]];
const b = await webkit.launch();
for (const st of (process.argv[4] || "drift,lava,nebula,smoke,marble").split(",")) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 762 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
    recordVideo: { dir: OUT, size: { width: 750, height: 1524 } } });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(500);
  await page.evaluate(([st, n]) => {
    const s = window.__store.getState();
    s.newGame({ playerCount: n, startingLife: 40 });
    const hues = ["gold", "blue", "magenta", "red", "green", "purple"];
    window.__store.getState().game.players.forEach((p, i) => window.__store.getState().setPlayerLook(p.id, `${hues[i]}-${st}`));
  }, [st, Number(process.env.PLAYERS || 3)]);
  await page.waitForTimeout(1500);   // settle (trimmed off)
  await page.waitForTimeout(3200);
  const v = page.video(); await ctx.close();
  renameSync(await v.path(), `${OUT}/${st}.webm`);
  console.log(st, "recorded");
}
await b.close();
