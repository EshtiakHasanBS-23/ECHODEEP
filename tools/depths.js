// Visual survey: jump to each depth, fire a full-charge ping, screenshot mid-wave.
// Usage: node depths.js [d1 d2 ...]   (default 1..8)
const { chromium } = require('playwright');
const path = require('path');
const list = process.argv.slice(2).map(Number);
const depths = list.length ? list : [1, 2, 3, 4, 5, 6, 7, 8];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(500);
  await p.click('#btn-play'); await p.waitForTimeout(600);
  for (const d of depths) {
    await p.evaluate((d) => { G.startDepth(d); G.player.inv = 999; }, d);
    await p.waitForTimeout(3200); // intro card fades, arrival flash decays
    await p.screenshot({ path: path.join(__dirname, `shots/depthv-${d}-quiet.png`) });
    await p.evaluate(() => { G.player.inv = 999; G.firePing(1); });
    await p.waitForTimeout(350);
    await p.screenshot({ path: path.join(__dirname, `shots/depthv-${d}.png`) });
  }
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
