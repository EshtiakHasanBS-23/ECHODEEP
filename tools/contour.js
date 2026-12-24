// The smooth cave outline, over many levels: the fine density field must agree with the tile grid
// that pathing and sonar use, the outline must be closed, drawn walls and collision must be the
// same curve, no stray specks of rock may float in the water, and flora must be rooted on rock.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const o = { levels: 0, buildMs: 0, gridMismatch: 0, offContour: 0, specks: 0, floating: 0, flora: 0, fewFlora: 0, orphanSegs: 0, maxJoint: 0 };
    for (let d = 1; d <= 10; d++) for (let s = 0; s < 12; s++) {
      const t = performance.now(), lv = new Level(d, d * 1000 + s); o.buildMs = Math.max(o.buildMs, performance.now() - t); o.levels++;
      for (let j = 0; j < lv.H - 1; j++) for (let i = 0; i < lv.W - 1; i++) if (lv.solidWorld(i * lv.S, j * lv.S) !== lv.g[j * lv.W + i]) o.gridMismatch++;
      let n = 0; for (const l of lv.cellSegs) if (l) n += l.length; o.orphanSegs += lv.segs.length / 4 - n;
      const done = new Set();
      for (const c of lv.chunks) {
        for (let q = c.a; q < c.b; q++) { if (Math.abs(lv.density(lv.px[q], lv.py[q]) - 0.5) > 0.06) o.offContour++; o.maxJoint = Math.max(o.maxJoint, Math.hypot(lv.px[q + 1] - lv.px[q], lv.py[q + 1] - lv.py[q])); }
        if (done.has(c.c0)) continue; done.add(c.c0);
        let len = 0, tile = false; // a pebble around a tile centre is real rock to pathing, so it may stay
        for (let q = c.c0; q < c.c1; q++) for (const dx of [-7, 7]) for (const dy of [-7, 7]) { const x = Math.round((lv.px[q] + dx) / lv.S) * lv.S, y = Math.round((lv.py[q] + dy) / lv.S) * lv.S; if (Math.hypot(x - lv.px[q], y - lv.py[q]) < 12) tile = true; }
        for (let q = c.c0; q < c.c1; q++) len += Math.hypot(lv.px[q + 1] - lv.px[q], lv.py[q + 1] - lv.py[q]);
        if (len < 45 && !tile) o.specks++;
      }
      const fl = lv.floraSpots(100); o.flora += fl.length; if (fl.length < 90) o.fewFlora++;
      for (const f of fl) if (lv.solidWorld(f.x, f.y) || !lv.solidWorld(f.x, f.y + f.up)) o.floating++;
    }
    return o;
  });
  r.buildMs = +r.buildMs.toFixed(1); r.maxJoint = +r.maxJoint.toFixed(1);
  console.log(JSON.stringify(r));
  console.log('ERRORS', errs.join('\n') || 'none');
  console.log('ALL PASS:', !r.gridMismatch && !r.orphanSegs && !r.offContour && !r.specks && !r.floating && !r.fewFlora && r.maxJoint < 11 && r.buildMs < 250 && !errs.length);
  await b.close();
})();
