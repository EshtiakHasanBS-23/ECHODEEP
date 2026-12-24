// Adaptations (mutations that change play): every offer includes one, and each does what its
// card says, checked in the running simulation, with a control run without it where it matters.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const ok = await p.evaluate(() => {
    const res = {}, real = G.frame; G.frame = () => {}; // the test alone steps the simulation
    const step = (n, keys = {}) => { for (let i = 0; i < n; i++) { Input.keys = keys; G.time += 1 / 60; G.update(1 / 60); Input.pressed = {}; } };
    const give = (...ids) => { for (const id of ids) { G.run.taken[id] = 1; UPGRADES.find((u) => u.id === id).apply(G.run.stats, G); } };
    // depth 4 (lurkers, eels, a shade), player in open water, everything else parked away
    const setup = (...ids) => {
      G.newRun(); G.startDepth(4); give(...ids); const pl = G.player, lv = G.level;
      G.crystals = []; G.bones = []; G.currents = [];
      let best = null; for (let k = 0; k < 4000 && !best; k++) { const i = 6 + Math.floor(Math.random() * (lv.W - 12)), j = 6 + Math.floor(Math.random() * (lv.H - 12)); if (lv.clearance(i, j, 3) && lv.los(i * lv.S - 80, j * lv.S, i * lv.S + 130, j * lv.S)) best = [i * lv.S, j * lv.S]; }
      pl.x = pl.safeX = best[0]; pl.y = pl.safeY = best[1]; pl.vx = pl.vy = 0; pl.facing = 0; pl.inv = 0;
      for (const e of G.enemies) { e.update = () => {}; e.x += 20000; if (e.body) for (const q of e.body) q.x += 20000; }
      return pl;
    };
    const bring = (type, dx) => { const e = G.enemies.find((q) => q.type === type); delete e.update; e.x = e.safeX = G.player.x + dx; e.y = e.safeY = G.player.y; e.vx = e.vy = 0; e.stun = 0; if (e.body) for (const q of e.body) { q.x = e.x; q.y = e.y; } return e; };
    const dash = () => { Input.pressed = { ShiftLeft: true }; Input.keys = { KeyD: true }; G.update(1 / 60); Input.pressed = {}; };
    // offers
    let always = true, seen = new Set(); setup();
    for (let i = 0; i < 300; i++) { const c = G.rollUpgrades(); always = always && c.length === 3 && new Set(c).size === 3 && c.some((u) => u.key); c.forEach((u) => seen.add(u.id)); }
    res.alwaysOneAdaptation = always; res.allCanAppear = seen.size === UPGRADES.length;
    // Needle Rush, and the same dash without it
    const pierce = (...ids) => { const pl = setup(...ids), hp = pl.hp, e = bring('lurker', 60); e.update = () => {}; dash(); step(10); return { stun: e.stun > 0, cd: pl.dashCd, hp: pl.hp === hp }; };
    const n1 = pierce('needle'), n0 = pierce(); res.needleStuns = n1.stun && n1.hp && n1.cd < 0.3; res.needleControl = !n0.stun && n0.cd > 0.8;
    // Shed Skin: a hunting lurker breaks off for the husk; without it, it keeps hunting
    const shed = (...ids) => { const pl = setup(...ids), e = bring('lurker', -78); e.state = 'hunt'; e.tx = pl.x; e.ty = pl.y; const at = [pl.x, pl.y]; dash(); step(14); return { state: e.state, d: Math.hypot(e.tx - at[0], e.ty - at[1]), skins: G.skins.length, cd: pl.skinCd }; };
    const s1 = shed('skin'), s0 = shed(); res.skinFools = s1.state !== 'hunt' && s1.d < 5 && s1.skins === 1; res.skinControl = s0.state === 'hunt' && s0.skins === 0;
    G.player.dashCd = 0; res.skinCooldown = (() => { setup('skin'); dash(); step(5); G.player.dashCd = 0; dash(); return G.skins.length === 1; })();
    step(160); res.skinFades = G.skins.length === 0;
    // Listening Skin: hidden → silent pings that nobody hears; moving → none
    { const pl = setup('listen'); let heard = 0; for (const e of G.enemies) if (e.hear) e.hear = () => heard++; let pulses = 0; const sp = G.silentPing; G.silentPing = function (...a) { pulses++; return sp.apply(this, a); }; G.time += 10; step(240); G.silentPing = sp; res.listenMaps = pl.hidden && pulses >= 2 && pulses <= 3 && heard === 0; G.pings = []; step(60, { KeyD: true }); step(60, { KeyA: true }); res.listenOnlyHidden = !G.pings.some((q) => q.quiet); }
    // silent pings don't ring crystals
    { const pl = setup(); const c = new Crystal(pl.x + 50, pl.y, 1, 0.5, 0); G.crystals = [c]; G.silentPing(pl.x, pl.y, 300); step(40); const quiet = c.ring === 0 && c.lit > 0; G.firePing(0); step(40); res.silentIsSilent = quiet && c.ring > 0; }
    // Shard Chorus
    { const pl = setup('chorus'); pl.dashCd = 1; const s = G.shards[0]; s.x = pl.x; s.y = pl.y; step(1); res.chorus = s.taken && pl.dashCd === 0 && G.pings.some((q) => q.quiet); }
    // Seed Burst
    { const f1 = (...ids) => { const pl = setup(...ids), e = bring('lurker', 90); e.update = () => {}; const f = new Flare(pl.x + 10, pl.y, 0, 0); f.life = 0.05; G.flares.push(f); step(8); return e.stun > 0; }; res.seedStuns = f1('seed'); res.seedControl = !f1(); }
    // Last Cry
    { const f1 = (...ids) => { const pl = setup(...ids), e = bring('lurker', 100), src = bring('eel', 40); e.update = src.update = () => {}; G.damage(src); return e.stun > 0 && pl.hp === 2; }; res.cryStuns = f1('cry'); res.cryControl = !f1(); }
    { const pl = setup('cry'); pl.hp = 1; const e = bring('lurker', 100); e.update = () => {}; G.damage(e); res.cryNotOnDeath = pl.dead && e.stun <= 0; }
    G.frame = real; Input.keys = {}; return res;
  });
  // screenshots: the choice, and a shed skin fooling a hunter
  await p.evaluate(() => { G.newRun(); G.time += 1; G.run.taken = {}; UI.upgrades(['needle', 'fins', 'skin'].map((i) => UPGRADES.find((u) => u.id === i))); G.state = 'upgrade'; });
  await p.waitForTimeout(1100); await p.screenshot({ path: path.join(__dirname, 'shots/201-adapt-cards.png') });
  await p.evaluate(() => { UI.upgrades(['listen', 'chorus', 'seed', 'cry'].map((i) => UPGRADES.find((u) => u.id === i))); });
  await p.waitForTimeout(1100); await p.screenshot({ path: path.join(__dirname, 'shots/202-adapt-cards2.png') });
  await p.evaluate(() => { G.startDepth(4); G.run.stats.skin = G.run.stats.needle = true; G.state = 'play'; UI.show('hud'); });
  await p.waitForTimeout(3300);
  await p.evaluate(() => { const e = G.enemies.find((q) => q.type === 'lurker'), pl = G.player; e.x = e.safeX = pl.x + 120; e.y = e.safeY = pl.y; e.state = 'hunt'; G.firePing(0.5); pl.facing = 0; });
  await p.keyboard.press('ShiftLeft'); await p.waitForTimeout(330); await p.screenshot({ path: path.join(__dirname, 'shots/203-shed-skin.png') });
  console.log(JSON.stringify(ok)); console.log('ERRORS', errs.join('\n') || 'none');
  console.log('ALL PASS:', Object.values(ok).every(Boolean) && !errs.length);
  await b.close();
})();
