// Fallen lights (the Hollow Heart): spawn rules, touching one heals (or gives a flare at full
// health), its song sends the Warden to it, each is taken once. Steps the sim; one screenshot.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const res = {}; G.newRun();
    const step = (n) => { for (let i = 0; i < n; i++) { G.time += 1 / 60; G.update(1 / 60); } };
    res.counts = [1, 2, 3, 4, 5, 6, 7, 8, 12].map((d) => { G.forceBlend = { home: 2, guest: 8 }; G.startDepth(d); return G.fallen.length; });
    G.startDepth(8); const pl = G.player; pl.inv = 999;
    const W = G.enemies.find((e) => e.type === 'warden');
    res.warden = !!W;
    const f = G.fallen[0], f2 = G.fallen[1];
    res.open = !G.level.solidWorld(f.x, f.y);
    // hurt: a fallen light mends one shell
    if (W) { W.x = f.x + 500; W.y = f.y; W.state = 'roam'; W.timer = 0; W.tx = W.x; W.ty = W.y; }
    pl.hp = 1; pl.x = f.x + 60; pl.y = f.y; pl.vx = pl.vy = 0; step(2);
    res.untouched = !f.taken;
    pl.x = f.x + 10; pl.y = f.y; step(2);
    res.healed = f.taken && pl.hp === 2;
    if (W) { res.wardenState = W.state; res.wardenTarget = Math.round(Math.hypot(W.tx - f.x, W.ty - f.y)); }
    res.codex = !!(G.codex && G.codex.fallen);
    // taken once
    const hp = pl.hp; step(30); pl.x = f.x; pl.y = f.y; step(2); res.once = pl.hp === hp;
    // full health: a flare instead
    if (f2) { pl.hp = G.run.stats.maxHp; const fl = G.flaresLeft; pl.x = f2.x; pl.y = f2.y; step(2); res.flare = f2.taken && G.flaresLeft === fl + 1 && pl.hp === G.run.stats.maxHp; }
    return res;
  });
  // screenshot: a fallen light, lit by your glow
  await p.evaluate(() => { const f = G.fallen[2]; G.player.x = f.x + 70; G.player.y = f.y + 10; G.player.hp = 3; for (const e of G.enemies) e.x += 20000; G.cam.x = f.x + 30; G.cam.y = f.y; UI.show('hud'); });
  await p.waitForTimeout(5500);
  await p.evaluate(() => { G.player.pingCd = 0; G.firePing(0); });
  await p.waitForTimeout(700);
  const clip = await p.evaluate(() => { const f = G.fallen[2], z = G.zoom * G.zoomMul, sx = (f.x - G.cam.x) * z + G.w / 2, sy = (f.y - G.cam.y) * z + G.h / 2; return { x: Math.max(0, Math.min(G.w - 420, sx - 160)), y: Math.max(0, Math.min(G.h - 260, sy - 130)), width: 420, height: 260 }; });
  await p.screenshot({ path: path.join(__dirname, 'shots/198-fallen-light.png'), clip });
  // and the release
  await p.evaluate(() => { const f = G.fallen[2]; G.player.hp = 2; G.player.x = f.x; G.player.y = f.y; });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(__dirname, 'shots/198b-fallen-taken.png'), clip });
  const ok = {
    spawn: r.counts[7] >= 2 && r.counts[8] >= 2 && [0, 1, 2, 3, 4, 5, 6].every((i) => r.counts[i] === 0),
    open: r.open, untouched: r.untouched, healed: r.healed, codex: r.codex, once: r.once, flare: r.flare !== false,
    wardenComes: !r.warden || (r.wardenState === 'hunt' && r.wardenTarget < 5),
    errors: errs.length === 0,
  };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
