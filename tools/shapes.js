// Cave architecture: every depth is built to its own plan, plans really differ, seeds differ
// within a plan, the same seed gives the same cave, the Hollow Heart keeps its Rift in the
// middle, and no level is cramped, empty, slow to build or a short stroll to the exit.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const o = { shapes: [], open: {}, route: {}, ms: 0, same: true, centred: true, seedsVary: true, built: true };
    // signature: how long the open runs are, across and down, compared with each other
    const sig = (lv) => { let h = 0, hn = 0, v = 0, vn = 0; const { W, H, g } = lv;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!g[j * W + i]) { h++; v++; if (g[j * W + i + 1]) hn++; if (g[(j + 1) * W + i]) vn++; }
      return [h / hn, v / vn]; };
    o.sig = {};
    for (let d = 1; d <= 12; d++) {
      let open = 0, route = 1e9, s = [0, 0]; let prev = '';
      for (let k = 0; k < 12; k++) {
        const t = performance.now(), lv = new Level(d, d * 977 + k); o.ms = Math.max(o.ms, performance.now() - t);
        if (!lv.g) { o.built = false; continue; }
        if (!k) { o.shapes.push(lv.shape); if (new Level(d, d * 977).g.join('') !== lv.g.join('')) o.same = false; }
        const key = lv.g.join(''); if (key === prev) o.seedsVary = false; prev = key;
        open += lv.g.reduce((a, c) => a + (c ? 0 : 1), 0) / lv.g.length / 12; route = Math.min(route, lv.maxDist);
        const q = sig(lv); s[0] += q[0] / 12; s[1] += q[1] / 12;
        if (lv.shape === 'rings' && Math.hypot(lv.exitTile % lv.W - lv.W / 2, Math.floor(lv.exitTile / lv.W) - lv.H / 2) > 2) o.centred = false;
      }
      o.open[d] = +open.toFixed(2); o.route[d] = route; if (d <= 8) o.sig[d] = s.map((x) => +x.toFixed(1));
    }
    o.ms = Math.round(o.ms); return o;
  });
  const S = r.sig;
  const ok = {
    eightPlans: new Set(r.shapes.slice(0, 8)).size === 8, endlessRepeatsLateOnes: r.shapes.slice(8).every((s, i) => s === r.shapes[4 + i]),
    built: r.built, same: r.same, seedsVary: r.seedsVary, riftInTheHollow: r.centred,
    shelfIsWide: S[1][0] > S[1][1] * 1.5, catacombIsTall: S[2][1] > S[2][0], terracesAreWide: S[4][0] > S[4][1] * 1.5,
    roomy: Object.values(r.open).every((v) => v > 0.36 && v < 0.75), notAStroll: Object.values(r.route).every((v) => v > 60),
    quick: r.ms < 400, errors: errs.length === 0,
  };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean)); await b.close();
})();
