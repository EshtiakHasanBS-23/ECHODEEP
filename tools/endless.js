// Endless depths: each is one place's cave crossed with another's inhabitants. Every cross must
// really contain its guest, a run sees all eight homes before repeating, neighbours differ,
// Daily Dives agree, and the name, walls, sound and backdrop all follow the cross.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const K = { 2: 'kelp', 3: 'murmurs', 4: 'bones', 5: 'vents', 7: 'bells', 8: 'fallen' }, o = {}, key = (b) => b.home + '/' + b.guest;
    let allHomes = true, neighbours = true, self = true;
    for (let t = 0; t < 200; t++) {
      const run = {}, l = []; for (let d = 9; d <= 32; d++) l.push(endlessBlend(d, run));
      if (new Set(l.slice(0, 8).map((q) => q.home)).size !== 8) allHomes = false;
      for (let i = 0; i < l.length; i++) { if (l[i].home === l[i].guest) self = false; if (i && (l[i].home === l[i - 1].home || l[i].guest === l[i - 1].guest)) neighbours = false; }
    }
    Object.assign(o, { allHomes, neighbours, self });
    o.runsDiffer = new Set(Array.from({ length: 20 }, () => { const run = {}; return key(endlessBlend(9, run)); })).size > 5;
    G.newRun(true); G.run.daily = 'x'; o.dailySame = [9, 12, 17].every((d) => key(endlessBlend(d, { daily: 'x' })) === key(endlessBlend(d, { daily: 'x' })));
    // the first eight depths are exactly themselves
    G.newRun(); o.early = [1, 2, 3, 4, 5, 6, 7, 8].every((d) => { G.startDepth(d); return key(G.blend) === d + '/' + d && G.depthCfg === DEPTHS[d - 1]; });
    // every cross holds its guest (and its home's own feature)
    const missing = []; o.follows = true;
    for (let h = 1; h <= 8; h++) for (const g of [2, 3, 4, 5, 7, 8]) if (g !== h) {
      G.forceBlend = { home: h, guest: g }; G.startDepth(9 + (h + g) % 6);
      if (!G[K[g]].length || (K[h] && !G[K[h]].length)) missing.push(h + '/' + g);
      if (G.level.shape !== Shapes.ORDER[h - 1] || G.depthCfg.name !== `The ${GUESTS[g]} ${HOMES[h - 1]}` || !/^\d+,\d+,\d+$/.test(G.depthCfg.wall)) o.follows = false;
      for (let i = 0; i < 20; i++) { G.time += 1 / 60; G.update(1 / 60); }
    }
    o.missing = missing; o.palettesIntact = DEPTHS[1].wall === '110,255,210' && DEPTHS[1].name === 'Kelp Catacombs';
    G.forceBlend = { home: 7, guest: 2 }; G.newRun(); G.startDepth(10); return o;
  });
  await p.waitForTimeout(1300); await p.screenshot({ path: path.join(__dirname, 'shots/220-endless-cross.png') });
  const card = await p.textContent('#intro');
  const ok = { ...r, missing: !r.missing.length, card: card.includes('The Overgrown Cathedral') && card.includes('Kelp beds'), errors: !errs.length };
  console.log(JSON.stringify({ missing: r.missing })); console.log(JSON.stringify(ok)); console.log('ERRORS', errs.join('\n') || 'none');
  console.log('ALL PASS:', Object.values(ok).every(Boolean)); await b.close();
})();
