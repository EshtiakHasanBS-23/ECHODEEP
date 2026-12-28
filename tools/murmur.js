// Murmur pockets (Murmuring Dark): spawn rules, your ping wakes a phantom that pings back
// after a beat, hunters go to the phantom (not you), the cooldown holds, and other echoes
// (crystals, vents, phantoms) don't wake it. Steps the sim; one screenshot of a phantom.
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
    res.counts = [1, 2, 3, 4, 7, 11].map((d) => { G.forceBlend = { home: 7, guest: 4 }; G.startDepth(d); return G.murmurs.length; });
    G.startDepth(3); G.player.inv = 999; G.player.hp = 9;
    const m = G.murmurs[0], pl = G.player;
    const L = G.enemies.find((e) => e.type === 'lurker');
    for (const e of G.enemies) if (e !== L) e.x += 20000;
    // a foreign echo (no player source) must not wake it
    const fake = new Ping(G.level, m.x + 40, m.y, 200, {}); fake.src = {}; G.pings.push(fake);
    pl.x = m.x + 9000; step(30);
    res.foreignIgnored = m.pending < 0 && m.phantom === 0;
    // stand within ping reach (line of sight), park the lurker far from both of you
    let spot = null;
    for (const rr of [200, 150, 260, 110]) { for (let a = 0; a < 6.28 && !spot; a += 0.2) { const x = m.x + Math.cos(a) * rr, y = m.y + Math.sin(a) * rr; if (!G.level.solidWorld(x, y) && G.level.los(x, y, m.x, m.y)) spot = [x, y]; } if (spot) break; }
    pl.x = spot[0]; pl.y = spot[1]; pl.vx = pl.vy = 0; pl.pingCd = 0;
    if (L) { L.x = m.x; L.y = m.y; let n = 0; while (n++ < 60) { const a = n * 0.7, x = m.x + Math.cos(a) * 420, y = m.y + Math.sin(a) * 420; if (!G.level.solidWorld(x, y)) { L.x = x; L.y = y; break; } } L.state = 'idle'; L.stun = 0; }
    G.firePing(0);
    if (L) { L.state = 'idle'; L.field = null; } // ignore what it heard from you; we test the phantom
    step(20); res.notYet = m.phantom === 0 && m.pending >= 0;
    step(30); res.phantom = m.phantom > 0; res.echo = G.pings.some((pg) => pg.src === m);
    if (L) { res.lurker = L.state; res.lurkerTarget = Math.round(Math.hypot(L.tx - m.x, L.ty - m.y)); res.lurkerTargetFromYou = Math.round(Math.hypot(L.tx - pl.x, L.ty - pl.y)); }
    res.codex = !!(G.codex && G.codex.murmur);
    // cooldown: an immediate second ping does not wake it again
    step(150); pl.pingCd = 0; G.firePing(0); step(60); res.cooldownHolds = m.phantom === 0 && m.pending < 0;
    return res;
  });
  await p.evaluate(() => { const m = G.murmurs[0]; G.player.x = m.x + 90; G.player.y = m.y; for (const e of G.enemies) e.x += 20000; G.cam.x = m.x; G.cam.y = m.y; UI.show('hud'); m.cd = 0; });
  await p.waitForTimeout(4300);
  await p.evaluate(() => { const m = G.murmurs[0]; m.cd = 0; m.pending = -1; G.player.pingCd = 0; G.firePing(0); });
  await p.waitForTimeout(1200);
  const clip = await p.evaluate(() => { const m = G.murmurs[0], z = G.zoom * G.zoomMul, sx = (m.x - G.cam.x) * z + G.w / 2, sy = (m.y - G.cam.y) * z + G.h / 2; return { x: Math.max(0, Math.min(G.w - 480, sx - 240)), y: Math.max(0, Math.min(G.h - 300, sy - 150)), width: 480, height: 300 }; });
  await p.screenshot({ path: path.join(__dirname, 'shots/193-murmur-phantom.png'), clip });
  const ok = {
    spawn: r.counts[2] >= 3 && [0, 1, 3, 4, 5].every((i) => r.counts[i] === 0),
    foreignIgnored: r.foreignIgnored, delayed: r.notYet, phantom: r.phantom && r.echo,
    lurkerChasesPhantom: r.lurker === undefined || ((r.lurker === 'investigate' || r.lurker === 'hunt') && r.lurkerTarget < 60),
    codex: r.codex, cooldownHolds: r.cooldownHolds, errors: errs.length === 0,
  };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
