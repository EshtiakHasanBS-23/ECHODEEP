// Codex: entries unlock on first encounter, persist, render locked/unlocked cards.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
  await p.click('#btn-codex'); await p.waitForTimeout(300);
  const before = await p.$eval('#codex-count', (e) => e.textContent);
  await p.click('#btn-codex-back');
  const got = await p.evaluate(() => {
    G.newRun(); G.startDepth(4); G.player.inv = 99;
    // reveal everything nearby by force, then step the sim so unlock logic runs
    for (const e of G.enemies) e.reveal = 1;
    for (const s of G.shards) s.reveal = 1;
    G.rift.known = false; G.pings.push(new Ping(G.level, G.rift.x, G.rift.y, 50, {}));
    for (let i = 0; i < 5; i++) G.update(1 / 60);
    const c = G.currents[0]; if (c) { G.player.x = c.pts[3][0]; G.player.y = c.pts[3][1]; for (let i = 0; i < 3; i++) G.update(1 / 60); }
    return Store.get('codex', {});
  });
  await p.evaluate(() => G.toMenu()); await p.waitForTimeout(300);
  await p.click('#btn-codex'); await p.waitForTimeout(300);
  const after = await p.$eval('#codex-count', (e) => e.textContent);
  await p.screenshot({ path: path.join(__dirname, 'shots/96-codex.png') });
  const expect = ['shard', 'drifter', 'lurker', 'shade', 'rift', 'current'];
  const ok = before.startsWith('0 of') && expect.every((k) => got[k]) && !got.warden && !got.heart;
  console.log('before:', before, '| after:', after, '| unlocked:', Object.keys(got).join(','));
  console.log('PASS:', ok);
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
