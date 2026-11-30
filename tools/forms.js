// Unlockable forms: locked/unlocked swatches, selection persists, player uses it, unlock shown at end.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.addInitScript(() => { try { localStorage.setItem('echodeep.prologueSeen', 'true'); } catch (e) {} });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
  await p.goto(url); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.setItem('echodeep.best', JSON.stringify({ depth: 7, score: 9000 })));
  await p.reload(); await p.waitForTimeout(700);
  const locked = await p.$$eval('.swatch.locked', (n) => n.map((x) => x.dataset.id));
  await p.click('.swatch[data-id="orchid"]'); await p.waitForTimeout(200);
  await p.click('.swatch[data-id="heart"]', { force: true }); await p.waitForTimeout(200); // locked: no change
  await p.screenshot({ path: path.join(__dirname, 'shots/30-forms-menu.png') });
  console.log('locked:', locked.join(','), '| selected:', await p.evaluate(() => G.form().id));
  await p.reload(); await p.waitForTimeout(600);
  console.log('persisted:', await p.evaluate(() => G.form().id));
  await p.click('#btn-play'); await p.waitForTimeout(1500);
  await p.evaluate(() => { G.player.inv = 0; });
  await p.screenshot({ path: path.join(__dirname, 'shots/31-forms-player.png'), clip: { x: 540, y: 280, width: 200, height: 200 } });
  // simulate a win → Heartsong unlock
  await p.evaluate(() => { G.run.depth = 8; G.run.won = true; G.win(); });
  await p.waitForTimeout(500);
  console.log('unlock text:', await p.$eval('#win-stats', (e) => (e.querySelector('.unlock') || {}).textContent));
  await p.screenshot({ path: path.join(__dirname, 'shots/32-forms-unlock.png') });
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
