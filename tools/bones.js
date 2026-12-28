// Bone fields (Bone Gardens, Choir of Teeth): spawn rules, rattle when you brush through
// fast, silence when drifting or swimming above, hunters hear it, and a hunter crossing
// the bones gives itself away. Steps the sim directly; one screenshot of a lit field.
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
    res.counts = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => { G.startDepth(d); return G.bones.length; });
    G.startDepth(4); G.player.inv = 999; G.player.hp = 9;
    res.onFloors = G.bones.every((f) => G.level.solidWorld(f.x, f.y + 3) && !G.level.solidWorld(f.x, f.y - 60)); // slopes: rock within ~36 px below
    const f = G.bones[0];
    const L = G.enemies.find((e) => e.type === 'lurker');
    for (const e of G.enemies) if (e !== L) e.x += 20000;
    const park = () => { if (L) { L.x = f.x + 300; L.y = f.y - 150; L.vx = L.vy = 0; L.state = 'idle'; L.stun = 9; } };
    // 1. drift slowly through: silent
    park(); f.cd = 0;
    const hold = (x, y, vx) => { G.player.x = x; G.player.y = y; G.player.vx = vx; G.player.vy = 0; step(1); };
    for (let i = 0; i < 20; i++) hold(f.x - 30 + i, f.y - 16, 30);
    res.driftSilent = f.cd <= 0;
    // 2. swim fast high above it: silent
    for (let i = 0; i < 20; i++) hold(f.x - 60 + i * 6, f.y - 90, 220);
    res.aboveSilent = f.cd <= 0;
    // 3. rush through: rattles, the hunter hears
    if (L) L.stun = 0;
    for (let i = 0; i < 6; i++) hold(f.x - 30 + i * 4, f.y - 16, 220);
    res.rushRattles = f.cd > 0 && f.shake > 0.5;
    res.lurkerHeard = L ? (L.state === 'investigate' || L.state === 'hunt') : 'no lurker';
    res.codex = !!(G.codex && G.codex.bones);
    // 4. a hunter crossing lights the bones
    if (L) {
      G.player.x = f.x + 600; G.player.y = f.y - 200; G.player.vx = G.player.vy = 0;
      step(70); f.lit = 0; f.cd = 0;
      L.stun = 0; L.state = 'investigate';
      let lit = false;
      for (let i = 0; i < 10; i++) { L.x = f.x - 40 + i * 8; L.y = f.y - 12; L.vx = 120; L.vy = 0; step(1); if (f.lit > 0.5 && f.cd > 0) lit = true; }
      res.hunterGivesAway = lit;
    }
    return res;
  });
  await p.evaluate(() => { const f = G.bones[0]; G.player.x = f.x + 40; G.player.y = f.y - 70; G.player.vx = G.player.vy = 0; G.cam.x = G.player.x; G.cam.y = G.player.y; G.player.inv = 999; f.lit = 1; f.mem = 1; f.shake = 1; for (const e of G.enemies) e.x += 20000; UI.show('hud'); });
  await p.waitForTimeout(4300);
  await p.evaluate(() => { const f = G.bones[0]; f.lit = 1; f.shake = 1; G.firePing(0.5); });
  await p.waitForTimeout(400);
  const clip = await p.evaluate(() => { const f = G.bones[0], z = G.zoom * G.zoomMul; const sx = (f.x - G.cam.x) * z + G.w / 2, sy = (f.y - G.cam.y) * z + G.h / 2; return { x: Math.max(0, Math.min(G.w - 420, sx - 210)), y: Math.max(0, Math.min(G.h - 240, sy - 150)), width: 420, height: 240 }; });
  await p.screenshot({ path: path.join(__dirname, 'shots/191-bone-field.png'), clip });
  // everything that grows or lies on rock really touches it, over many levels
  const grounded = await p.evaluate(() => {
    let n = 0, bad = 0, beds = 0;
    for (let t = 0; t < 8; t++) { G.newRun(); G.startDepth(4); for (const f of G.bones) { beds++; for (const s of f.bones) { n++; if (![2, 4, 6].some((q) => G.level.solidWorld(f.x + s.x, f.y + s.y + q)) || G.level.solidWorld(f.x + s.x, f.y + s.y - 14)) bad++; } } }
    return { beds: beds / 8, n, bad };
  });
  const ok = {
    grounded: grounded.n > 100 && grounded.bad / grounded.n < 0.02,
    spawn: r.counts[3] >= 4 && r.counts[5] >= 1 && [0, 1, 2, 4, 6, 7].every((i) => r.counts[i] === 0),
    onFloors: r.onFloors, driftSilent: r.driftSilent, aboveSilent: r.aboveSilent, rushRattles: r.rushRattles,
    lurkerHeard: r.lurkerHeard === true || r.lurkerHeard === 'no lurker', codex: r.codex, hunterGivesAway: r.hunterGivesAway !== false, errors: errs.length === 0,
  };
  console.log(JSON.stringify({ ...r, grounded })); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
