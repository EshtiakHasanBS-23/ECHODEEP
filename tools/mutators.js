// Endless twists: stacking from Endless depth 5, the two rule-changing twists
// (The Hush, Lantern Sea), and daily determinism. Also screenshots Lantern Sea.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const res = {};
    G.newRun();
    // 1) single twist below Endless 5, two distinct twists from Endless 5 (depth 13)
    let single = true, pairs = true, distinct = true;
    for (let i = 0; i < 30; i++) { G.startDepth(9 + (i % 4)); if (G.muts.length !== 1) single = false; }
    for (let i = 0; i < 30; i++) { G.startDepth(13 + (i % 3)); if (G.muts.length !== 2) pairs = false; if (G.muts[0].id === G.muts[1].id) distinct = false; }
    res.singleBelow13 = single; res.twoFrom13 = pairs && distinct;
    res.comboName = G.mut.name.includes(' & ');
    // 2) daily runs pick the same twists
    G.newRun(true); G.run.daily = 'mutcheck'; G.startDepth(14); const a = G.mut.id; G.startDepth(14); res.dailyDeterministic = G.mut.id === a;
    G.newRun();
    // 3) The Hush: Lurkers 25% faster, pings half as loud
    let hush = null, base = null;
    for (let i = 0; i < 200 && (!hush || !base); i++) {
      G.startDepth(10);
      const L = G.enemies.find((e) => e.type === 'lurker'); if (!L) continue;
      if (G.has('quiet') && !hush) hush = L.speedMul; else if (!G.mut.id.includes('quiet') && !base) base = L.speedMul;
    }
    res.hushFaster = !!hush && !!base && Math.abs(hush / base - 1.25) < 0.01;
    // 4) Lantern Sea: map complete, never hidden
    let lit = false;
    for (let i = 0; i < 200 && !lit; i++) { G.startDepth(10); lit = G.has('glowsea'); }
    res.lanternFound = lit;
    if (lit) {
      res.lanternMapComplete = G.level.mem.every((v) => v === 1);
      G.depthStartT = G.time - 10; for (const k in Input.keys) Input.keys[k] = false;
      G.player.inv = 999;
      for (let i = 0; i < 90; i++) { G.time += 1 / 60; G.update(1 / 60); }
      res.lanternNeverHidden = G.player.still > 1 && !G.player.hidden;
    }
    return res;
  });
  await p.waitForTimeout(3300);
  await p.screenshot({ path: path.join(__dirname, 'shots/110-lantern-sea.png') });
  console.log(JSON.stringify(r));
  console.log('ALL PASS:', Object.values(r).every((v) => v === true));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
