// The descent: entering the open Rift plays a ~1.15 s dive (spiral, zoom, washout), then the
// mutation cards; picking one arrives at the next depth with a fading tint and normal vulnerability.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  await p.evaluate(() => { G.newRun(); G.startDepth(1); UI.show('hud'); G.player.inv = 999; for (const e of G.enemies) e.x += 9000; });
  await p.waitForTimeout(1200);
  await p.evaluate(() => { const r = G.rift; r.open = true; G.levelShards = G.required; G.player.x = r.x - 30; G.player.y = r.y; G.cam.x = G.player.x; G.cam.y = G.player.y; });
  const seen = [];
  const t0 = Date.now();
  let shotMid = false, shotLate = false;
  while (Date.now() - t0 < 3000) {
    const s = await p.evaluate(() => ({ st: G.state, k: G.descT || 0, z: +(G.zoomMul || 1).toFixed(2), d: G.desc ? +Math.hypot(G.player.x - G.desc.x, G.player.y - G.desc.y).toFixed(1) : null }));
    seen.push(s);
    if (s.st === 'descending' && s.k > 0.45 && !shotMid) { shotMid = true; await p.screenshot({ path: path.join(__dirname, 'shots/150-descend-mid.png') }); }
    if (s.st === 'descending' && s.k > 0.95 && !shotLate) { shotLate = true; await p.screenshot({ path: path.join(__dirname, 'shots/151-descend-late.png') }); }
    if (s.st === 'upgrade') break;
    await p.waitForTimeout(40);
  }
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(__dirname, 'shots/152-descend-cards.png') });
  const desc = seen.filter((s) => s.st === 'descending');
  const r = {
    sawDescending: desc.length > 5,
    zoomedIn: Math.max(...desc.map((s) => s.z)) > 1.8,
    spiralTightens: desc.length > 3 && desc[desc.length - 1].d < desc[0].d,
    endedOnCards: seen[seen.length - 1].st === 'upgrade',
    ms: desc.length ? Math.round(desc[desc.length - 1].k * 1000) : 0,
  };
  await p.keyboard.press('Digit1');
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(__dirname, 'shots/153-arrive.png') });
  const arr = await p.evaluate(() => ({ st: G.state, depth: G.run.depth, arriveT: G.arriveT, inv: G.player.inv }));
  await p.waitForTimeout(1000);
  const later = await p.evaluate(() => ({ arriveT: G.arriveT, z: +G.zoomMul.toFixed(2) }));
  r.arrived = arr.st === 'play' && arr.depth === 2 && arr.arriveT > 0 && arr.inv < 10;
  r.tintFades = later.arriveT === 0 && later.z < 1.15;
  console.log(JSON.stringify(r), JSON.stringify(arr), JSON.stringify(later));
  console.log('ERRORS', errs.length ? errs : 'none');
  console.log('ALL PASS:', Object.values(r).every((v) => v === true || typeof v === 'number') && !errs.length);
  await b.close();
})();
