// Singing Crystals: spawn from depth 2, a ping makes one ring (echo + glow + sound),
// hunters investigate the crystal, cooldown prevents endless echo loops.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(500);
  await p.click('#btn-play'); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const res = {};
    const step = (n) => { for (let i = 0; i < n; i++) { G.time += 1 / 60; G.update(1 / 60); } };
    G.startDepth(1); res.noneAtDepth1 = G.crystals.length === 0;
    let counts = [];
    for (let i = 0; i < 10; i++) { G.startDepth(2 + (i % 6)); counts.push(G.crystals.length); }
    res.spawnFromDepth2 = counts.every((c) => c >= 1);
    res.spawnCounts = counts.join(',');
    // put the player next to a crystal (clear line), give it one Lurker far away in hearing range of the crystal
    G.startDepth(4); G.player.inv = 999; G.depthStartT = G.time - 10;
    const c = G.crystals[0];
    let placed = false;
    for (const d of [60, 90, 120, 45, 150, 35, 180]) for (let a = 0; a < 6.28 && !placed; a += 0.15) {
      const x = c.cx + Math.cos(a) * d, y = c.cy + Math.sin(a) * d;
      if (!G.level.solidWorld(x, y) && G.level.los(x, y, c.cx, c.cy)) { G.player.x = x; G.player.y = y; G.player.vx = G.player.vy = 0; placed = true; res.home = [x, y]; break; }
    }
    res.placed = placed;
    G.enemies = G.enemies.filter((e) => e.type === 'lurker').slice(0, 1);
    const L = G.enemies[0]; L.state = 'idle'; L.stun = 0;
    // park the Lurker where only the crystal's song (560) reaches, not the player's tiny ping
    for (let a = 0; a < 6.28; a += 0.2) { const x = c.cx + Math.cos(a) * 480, y = c.cy + Math.sin(a) * 480; if (!G.level.solidWorld(x, y)) { L.x = x; L.y = y; break; } }
    G.run.stats.pingR = Math.max(G.run.stats.pingR, 200);
    G.firePing(0); // small ping reaches the crystal
    const pings0 = G.pings.length;
    step(30);
    res.rang = c.ring > 0.8;
    res.emittedEcho = G.pings.some((pg) => pg.src === c);
    res.lurkerInvestigatesCrystal = L.state === 'investigate' && Math.hypot(L.tx - c.cx, L.ty - c.cy) < 5;
    res.codexUnlocked = !!(G.codex && (G.codex.crystal || (G.codex.has && G.codex.has('crystal')))) || JSON.stringify(localStorage.getItem('echodeep.codex') || '').includes('crystal');
    // cooldown: a second ping right away does not re-trigger
    const cd = c.cd; G.player.pingCd = 0; G.firePing(0); step(20);
    res.cooldownHolds = G.pings.filter((pg) => pg.src === c).length <= 1 && c.cd < cd;
    // and it fades
    step(60 * 9); res.fades = c.ring < 0.05;
    // Glass Choir upgrade: the song stuns a hunter close to the crystal, and rings twice as long
    G.run.stats.choir = true; c.cd = 0; L.stun = 0; L.state = 'idle';
    // try several radii: a single 100 px ring sometimes found no open water with line of sight
    let lspot = false;
    for (const rr of [100, 80, 60, 120, 45]) { for (let a = 0; a < 6.28 && !lspot; a += 0.1) { const x = c.cx + Math.cos(a) * rr, y = c.cy + Math.sin(a) * rr; if (!G.level.solidWorld(x, y) && !G.level.solidWorld(x + 10, y) && !G.level.solidWorld(x - 10, y) && G.level.los(c.cx, c.cy, x, y)) { L.x = x; L.y = y; lspot = true; } } if (lspot) break; }
    // the player drifts during the long fade step above; bring them back within ping reach
    G.player.x = res.home[0]; G.player.y = res.home[1]; G.player.vx = G.player.vy = 0;
    G.player.pingCd = 0; G.firePing(0);
    // hold it on its spot until the crystal rings: left over speed could carry it round a corner first
    { const lx = L.x, ly = L.y; for (let i = 0; i < 25 && L.stun <= 0; i++) { L.x = lx; L.y = ly; L.vx = L.vy = 0; step(1); } }
    res.choirStuns = L.stun > 0; delete res.home; if (!res.choirStuns) res.choirDbg = { lspot, ring: +c.ring.toFixed(2), cd: +c.cd.toFixed(2), dL: Math.round(dist(L.x, L.y, c.cx, c.cy)), dP: Math.round(dist(G.player.x, G.player.y, c.cx, c.cy)), pingR: G.run.stats.pingR, Ltype: L.type };
    step(60 * 4); res.choirLonger = c.ring > 0.6; // plain crystals would be below 0.5 by now
    G.run.stats.choir = false;
    return res;
  });
  await p.evaluate(() => { const c = G.crystals[0]; G.player.x = c.cx + 40; G.player.y = c.cy; G.player.pingCd = 0; c.cd = 0; G.firePing(0.6); });
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(__dirname, 'shots/111-crystal.png') });
  console.log(JSON.stringify(r));
  const { spawnCounts, ...flags } = r;
  console.log('ALL PASS:', Object.values(flags).every((v) => v === true));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
