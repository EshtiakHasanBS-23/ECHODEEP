// UI gallery: every screen at Retina density, for judging clarity and layout.
// Usage: node ui.js [w h dpr]   → shots/170-ui-*.png
const { chromium } = require('playwright');
const path = require('path');
const [W, H, D] = process.argv.slice(2).map(Number);
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: W || 1440, height: H || 900 }, deviceScaleFactor: D || 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(1200);
  const shot = async (n) => { await p.waitForTimeout(650); await p.screenshot({ path: path.join(__dirname, `shots/170-ui-${n}.png`) }); console.log('shot', n); };
  await shot('menu');
  for (const s of ['howto', 'settings', 'codex']) { await p.evaluate((s) => UI.show(s), s); await shot(s); }
  await p.evaluate(() => { UI.show('menu'); G.settings.hints = false; G.newRun(); G.startDepth(3); UI.show('hud'); G.player.inv = 999; G.hintQueue = []; });
  await p.waitForTimeout(4600); // let the intro card finish
  await p.evaluate(() => { G.firePing(1); G.levelShards = 2; UI.updateHud(true); UI.toast('That glimmer is an Echo Shard ◆. Collect enough to open the Rift.', 6); });
  await p.waitForTimeout(500); await shot('hud');
  await p.evaluate(() => G.pause()); await shot('pause');
  await p.evaluate(() => { G.resume(); UI.upgrades(G.rollUpgrades()); G.state = 'upgrade'; }); await shot('upgrade');
  await p.evaluate(() => { UI.show('hud'); G.state = 'play'; G.player.inv = 0; G.player.hp = 1; G.damage({ type: 'lurker', x: G.player.x, y: G.player.y }); });
  await p.waitForTimeout(5200); await shot('dead');
  await p.evaluate(() => { const run = G.run; run.depth = 8; run.score = 18450; run.shards = 34; run.newBest = true; UI.endScreen('win', run, { score: 12000 }); });
  await p.waitForTimeout(3200); await shot('win');
  console.log('ERRORS', errs.length ? errs : 'none');
  await b.close();
})();
