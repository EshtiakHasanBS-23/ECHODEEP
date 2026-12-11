// Collision safety net: a body pushed into rock goes back to its last safe spot, and if that
// spot is far away (the body was teleported: spawns, finale, tests) it moves to the nearest
// open water instead of snapping across the map. Drops an idle Lurker on a grid of open spots
// next to walls at depths 2-5 and checks no single 0.05 s step moves it more than 150 px.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    let tested = 0, worst = 0, inRock = 0;
    for (const d of [2, 3, 4, 5]) {
      G.newRun(); G.startDepth(d); G.player.inv = 1e9;
      const L = G.enemies.find((e) => e.type === 'lurker'); if (!L) continue;
      for (const e of G.enemies) if (e !== L) e.x += 20000;
      const lv = G.level;
      for (let x = 100; x < lv.W * lv.S; x += 60) for (let y = 100; y < lv.H * lv.S; y += 60) {
        if (lv.solidWorld(x, y)) continue;
        tested++;
        L.x = x; L.y = y; L.vx = L.vy = 0; L.state = 'idle'; L.stun = 0; L.homeX = x; L.homeY = y; L.atk = null;
        G.update(0.05);
        worst = Math.max(worst, Math.hypot(L.x - x, L.y - y));
        if (lv.solidWorld(L.x, L.y)) inRock++;
      }
    }
    return { tested, worst: Math.round(worst), inRock };
  });
  console.log(JSON.stringify(r));
  const ok = r.tested > 1000 && r.worst < 150 && r.inRock === 0 && errs.length === 0;
  if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', ok);
  await b.close();
})();
