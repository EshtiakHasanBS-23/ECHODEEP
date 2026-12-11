// Hydrothermal vents (depth 5+): spawn rules, the idle → rumble → erupt cycle, the warm
// light-ping, the upward shove, hunters hearing it, codex entry. Steps the sim directly.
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
    res.counts = [1, 3, 4, 5, 6, 7, 8].map((d) => { G.startDepth(d); return G.vents.length; });
    res.onFloors = G.vents.every((v) => G.level.solidWorld(v.x, v.y + 14) && !G.level.solidWorld(v.x, v.y - 120));
    G.startDepth(6); G.player.inv = 999; G.player.hp = 9;
    for (const e of G.enemies) e.x += 20000;
    const v = G.vents[0]; if (!v) return { ...res, noVent: true };
    // stand the player in the column, a little above the chimney
    G.player.x = v.x; G.player.y = v.y - 60; G.player.vx = G.player.vy = 0;
    // a lurker within earshot
    const L = G.enemies.find((e) => e.type === 'lurker');
    if (L) { L.x = v.x + 380; L.y = v.y - 80; L.state = 'idle'; L.stun = 0; }
    v.t = v.period - 0.01; v.state = 'idle';
    step(2); res.rumble = v.state === 'rumble';
    const pingsBefore = G.pings.filter((pg) => pg.src === v).length;
    G.player.x = v.x; G.player.y = v.y - 60; G.player.vx = G.player.vy = 0;
    step(Math.ceil(1.1 * 60) + 1); res.erupt = v.state === 'erupt';
    res.lightPing = G.pings.filter((pg) => pg.src === v).length === pingsBefore + 1;
    G.player.x = v.x; G.player.y = v.y - 60; G.player.vx = G.player.vy = 0;
    const y0 = G.player.y; step(20); res.rise = Math.round(y0 - G.player.y);
    res.lurkerHeard = L ? L.state === 'investigate' || L.state === 'hunt' : 'no lurker';
    res.codex = !!(G.codex && G.codex.vent);
    res.heat = +v.heat.toFixed(2);
    step(90); res.backToIdle = v.state === 'idle';
    return res;
  });
  // eruption screenshot through the real loop
  await p.evaluate(() => { const v = G.vents[0]; G.player.x = v.x + 140; G.player.y = v.y - 70; G.cam.x = G.player.x; G.cam.y = G.player.y; v.t = 0; v.state = 'idle'; UI.show('hud'); });
  await p.waitForTimeout(4200); // let the depth title card fade
  await p.evaluate(() => { const v = G.vents[0]; v.t = v.period - 0.05; v.state = 'idle'; });
  await p.waitForTimeout(1650);
  await p.screenshot({ path: path.join(__dirname, 'shots/190-vent-erupt.png') });
  const ok = {
    noneShallow: r.counts[0] === 0 && r.counts[1] === 0 && r.counts[2] === 0,
    spawnDeep: r.counts.slice(3).every((n) => n >= 1),
    onFloors: r.onFloors, cycle: r.rumble && r.erupt && r.backToIdle, lightPing: r.lightPing,
    pushesUp: r.rise > 40, lurkerHeard: r.lurkerHeard === true || r.lurkerHeard === 'no lurker', codex: r.codex, errors: errs.length === 0,
  };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
