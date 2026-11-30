// Tests the depth-8 Heartstone finale and the victory screen.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800);
  await p.evaluate(() => { G.newRun(); G.startDepth(8); });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const w = G.enemies.find((e) => e.type === 'warden'); w.x = G.player.x + 220; w.y = G.player.y; w.reveal = 1; G.player.inv = 99; for (let i = 0; i < 120; i++) G.update(1 / 60); w.reveal = 1; G.firePing(0.3); });
  await p.waitForTimeout(700); await p.screenshot({ path: path.join(__dirname, 'shots/19-warden.png') });
  await p.evaluate(() => { for (const s of G.shards.slice(0, G.required)) { G.player.x = s.x; G.player.y = s.y; G.update(1 / 60); G.update(1 / 60); } });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const r = G.rift; G.player.x = r.x - 20; G.player.y = r.y; G.player.safeX = G.player.x; G.player.safeY = G.player.y; });
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(__dirname, 'shots/20-finale-a.png') });
  await p.waitForTimeout(2000); await p.screenshot({ path: path.join(__dirname, 'shots/21-finale-b.png') });
  await p.waitForTimeout(3000);
  console.log('state', await p.evaluate(() => G.state));
  await p.screenshot({ path: path.join(__dirname, 'shots/22-win.png') });
  await p.click('#btn-endless'); await p.waitForTimeout(400);
  console.log('after endless', await p.evaluate(() => G.state));
  await p.keyboard.press('Digit2'); await p.waitForTimeout(600);
  console.log('endless depth', await p.evaluate(() => [G.state, G.run.depth, G.depthCfg.name]));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
