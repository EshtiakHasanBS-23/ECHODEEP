// Great bells (Abyssal Cathedral): spawn rules, the swing tell comes before the toll, the toll
// sends its own wave and masks your noise for a moment (a Lurker that would hear your ping
// doesn't), and once the mask runs out it hears you again. Steps the sim; screenshot of a toll.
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
    res.counts = [1, 2, 3, 4, 5, 6, 7, 8, 11].map((d) => { G.forceBlend = { home: 2, guest: 7 }; G.startDepth(d); return G.bells.length; });
    G.startDepth(7); G.player.inv = 999; G.player.hp = 9;
    const bell = G.bells[0], pl = G.player;
    res.hangs = bell ? { len: bell.len, vault: G.level.solidWorld(bell.x, bell.y - 3), water: !G.level.solidWorld(bell.cx, bell.cy) } : null;
    const L = G.enemies.find((e) => e.type === 'lurker');
    for (const e of G.enemies) if (e !== L) e.x += 20000;
    // the player and a Lurker in open water ~340 px apart, with line of sight
    let spot = null;
    for (const { x: px, y: py } of G.level.spawnPoints(30, 0, 0, 2, [])) { for (let a = 0; a < 6.28; a += 0.3) { const x = px + Math.cos(a) * 340, y = py + Math.sin(a) * 340; if (!G.level.solidWorld(x, y) && G.level.los(px, py, x, y)) { spot = { px, py, x, y }; break; } } if (spot) break; }
    res.spot = !!spot;
    const reset = () => { pl.x = spot.px; pl.y = spot.py; pl.vx = pl.vy = 0; pl.pingCd = 0; if (L) { L.x = spot.x; L.y = spot.y; L.vx = L.vy = 0; L.state = 'idle'; L.stun = 0; L.field = null; } };
    for (const o of G.bells) { o.t = 0; o.state = 'idle'; } // keep the other bells quiet
    // the tell: the bell swings before it tolls
    bell.t = bell.period - 0.05; step(6);
    res.swinging = bell.state === 'swing' && G.tollMask === 0;
    step(40); res.swingAngle = +Math.abs(bell.ang).toFixed(3);
    step(40);
    res.tolled = G.tollMask > 0 && bell.ring > 0.5 && G.pings.some((pg) => pg.src === bell);
    res.codex = !!(G.codex && G.codex.bell);
    // under the toll: your ping goes unheard
    reset(); G.firePing(0); step(2);
    res.maskedLurker = L ? L.state : 'none';
    // after the mask: heard again
    step(200); res.maskOver = G.tollMask === 0;
    reset(); G.firePing(0); step(2);
    res.unmaskedLurker = L ? L.state : 'none';
    return res;
  });
  // screenshot: the bell mid-toll, the player nearby
  await p.evaluate(() => { const bl = G.bells[0]; G.player.x = bl.cx + 140; G.player.y = bl.cy + 60; let n = 0; while (G.level.solidWorld(G.player.x, G.player.y) && n++ < 30) G.player.x -= 10; for (const e of G.enemies) e.x += 20000; G.cam.x = bl.cx + 60; G.cam.y = bl.cy; UI.show('hud'); bl.t = -99; });
  await p.waitForTimeout(5500);
  await p.evaluate(() => { const bl = G.bells[0]; bl.t = bl.period - 0.1; G.player.inv = 0; for (const e of G.enemies) e.x += 20000; });
  await p.waitForTimeout(1800);
  const clip = await p.evaluate(() => { const bl = G.bells[0], z = G.zoom * G.zoomMul, sx = (bl.cx - G.cam.x) * z + G.w / 2, sy = (bl.cy - G.cam.y) * z + G.h / 2; return { x: Math.max(0, Math.min(G.w - 560, sx - 230)), y: Math.max(0, Math.min(G.h - 340, sy - 170)), width: 560, height: 340 }; });
  console.log('at shot', JSON.stringify(await p.evaluate(() => ({ scr: [Math.round((G.player.x - G.cam.x) * G.zoom * G.zoomMul + G.w / 2), Math.round((G.player.y - G.cam.y) * G.zoom * G.zoomMul + G.h / 2)], inv: G.player.inv, z: G.zoom * G.zoomMul, mask: G.tollMask, ring: G.bells[0].ring, state: G.state, dead: G.player.dead, px: Math.round(G.player.x - G.bells[0].cx) }))));
  await p.screenshot({ path: path.join(__dirname, 'shots/197-bell-toll.png'), clip });
  await p.screenshot({ path: path.join(__dirname, 'shots/197b-bell-you.png'), clip: await p.evaluate(() => ({ x: Math.round((G.player.x - G.cam.x) * G.zoom * G.zoomMul + G.w / 2) - 90, y: Math.round((G.player.y - G.cam.y) * G.zoom * G.zoomMul + G.h / 2) - 70, width: 180, height: 140 })) });
  const ok = {
    spawn: r.counts[6] >= 1 && r.counts[8] >= 1 && [0, 1, 2, 3, 4, 5, 7].every((i) => r.counts[i] === 0),
    hangs: !!r.hangs && r.hangs.vault && r.hangs.water, setup: r.spot,
    tellFirst: r.swinging && r.swingAngle > 0.02, tolled: r.tolled, codex: r.codex,
    maskedUnheard: r.maskedLurker === 'idle' || r.maskedLurker === 'none',
    heardAfter: r.maskOver && (r.unmaskedLurker === 'investigate' || r.unmaskedLurker === 'hunt' || r.unmaskedLurker === 'none'),
    errors: errs.length === 0,
  };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
