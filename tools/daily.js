// Daily Dive must be deterministic: same caves, shards, enemies and upgrade offers.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
  const sig = () => p.evaluate(() => {
    G.newRun(true);
    const out = [];
    for (let d = 1; d <= 3; d++) {
      if (d > 1) G.startDepth(d);
      out.push([G.level.W, G.level.exitTile, G.shards.map((s) => s.x + ',' + s.y).join(';'), G.enemies.map((e) => e.type + Math.round(e.x)).join(';'), G.rollUpgrades().map((u) => u.id).join(',')].join('|'));
    }
    return out.join('#');
  });
  const a = await sig(), c = await sig();
  const n = await p.evaluate(() => { G.newRun(false); return G.level.exitTile + '|' + G.shards.map((s) => s.x).join(); });
  const n2 = await p.evaluate(() => { G.newRun(false); return G.level.exitTile + '|' + G.shards.map((s) => s.x).join(); });
  console.log('daily deterministic:', a === c, ' normal runs differ:', n !== n2, ' sig len', a.length);
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
