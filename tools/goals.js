// Depth goals: Three Voices and The Drowned Star, played through the real simulation.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(600);
  const shot = (n) => p.screenshot({ path: path.join(__dirname, `shots/${n}.png`) });
  const res = await p.evaluate(() => {
    const r = {}; window.realFrame = G.frame; G.frame = () => {};
    window.step = (sec, keys = {}) => { for (let i = 0; i < sec * 60; i++) { Input.keys = Object.assign({}, keys); G.time += 1 / 60; G.update(1 / 60); Input.pressed = {}; } Input.keys = {}; };
    window.start = (goal, d) => { G.forceGoal = goal; G.newRun(); G.startDepth(d); G.time += 10; G.currents = []; G.vents = []; };
    const put = (x, y) => { G.player.x = x; G.player.y = y; G.player.vx = G.player.vy = 0; };
    const tapPing = () => { Input.pressed.Space = true; step(1 / 60); step(0.6); };
    // which depths: shards on 1, 2, 4, 6, 8; the two goals alternate on 3, 5, 7
    const seq = (flip) => [1, 2, 3, 4, 5, 6, 7, 8].map((d) => Goals.pick(d, { flip })).join();
    r.plan = seq(0) === 'shards,shards,voices,shards,star,shards,voices,shards' && seq(1) === 'shards,shards,star,shards,voices,shards,star,shards';
    const daily = () => [3, 5, 7, 9, 10, 11, 12].map(((run) => (d) => Goals.pick(d, run))({ daily: '2026-01-02' })).join(); r.dailySame = daily() === daily();
    r.endlessMix = new Set(Array.from({ length: 60 }, () => Goals.pick(9, {}))).size === 3;
    // placement over many caves: always reachable and apart
    let bad = 0;
    for (let i = 0; i < 60; i++) for (const [g, d] of [['voices', 3], ['star', 5]]) {
      start(g, d); const lv = G.level, objs = g === 'star' ? [G.star] : G.stones;
      if (G.goal.id !== g) bad++;
      for (const o of objs) { const [a, c] = lv.tileOf(o.x, o.y); if (lv.solidAt(a, c) || lv.dist[c * lv.W + a] < 0 || Math.hypot(o.x - G.rift.x, o.y - G.rift.y) < 150) bad++; }
    }
    r.placed = bad === 0;
    // voices
    start('voices', 3); G.enemies = []; const [s0, s1, s2] = G.stones;
    for (const s of G.shards.slice(0, 5)) { put(s.x, s.y); step(1 / 30); } r.shardsDontOpen = !G.rift.open && G.levelShards >= 4;
    put(s0.x, s0.y + 40); step(1); r.asleep = !s0.singing && s0.known && s0.k === 0;
    const heard = []; const L = new Lurker(s0.x + 400, s0.y, 3); L.hear = (x, y, l, g, kind) => heard.push(kind); L.update = () => {}; G.enemies = [L];
    tapPing(); r.wakes = s0.singing; step(2); r.fills = s0.k > 0.35 && s0.k < 0.75; r.lures = heard.includes('goal'); heard.length = 0; G.tollMask = 9; Goals.noise(L.x, L.y, 999); r.bellMasks = !heard.length; G.tollMask = 0;
    const k = s0.k; put(s1.x, s1.y); step(2); r.drains = s0.k < k && s0.k > 0; step(8); r.sleepsAgain = !s0.singing && s0.k === 0;
    put(s0.x, s0.y + 40); G.player.inv = 0; tapPing(); G.enemies = []; const hunter = new Lurker(s0.x + 60, s0.y + 10, 3); step(3.9); G.enemies = [hunter]; G.player.inv = 9; hunter.update = () => {}; step(1.2);
    r.finishStuns = s0.done && hunter.stun > 0; G.enemies = [];
    r.notYet = !G.rift.open; for (const s of [s1, s2]) { put(s.x, s.y + 30); tapPing(); step(7); } r.voicesOpen = G.rift.open && Goals.count() === 3;
    put(G.rift.x + 10, G.rift.y); step(0.1); r.voicesDescend = G.state === 'descending';
    // a stone behind a ledge must still wake: ping from the far side of rock, inside the ring
    start('voices', 3); G.enemies = []; { const s = G.stones[0]; G.level.los = () => false; const sw = Ping.prototype.sweeps; Ping.prototype.sweeps = () => false; put(s.x, s.y - 60); tapPing(); r.wakesBehindLedge = s.singing; Ping.prototype.sweeps = sw; }
    // star
    start('star', 5); G.enemies = []; const st = G.star, P = G.player;
    put(st.x, st.y); step(0.1); r.pickup = st.held && G.rift.known && !G.rift.open;
    const speed = () => { const v0 = Math.max(...[['KeyD', 1], ['KeyA', 1], ['KeyW', 1], ['KeyS', 1]].map(([key]) => { put(P.x, P.y); let m = 0; for (let i = 0; i < 40; i++) { step(1 / 60, { [key]: true }); m = Math.max(m, P.speedNow); } return m; })); return v0; };
    const slow = speed(); r.stillHeld = st.held; step(2); r.noHiding = !P.hidden;
    Input.pressed.ShiftLeft = true; step(0.2); r.dashDrops = !st.held; step(0.1); const fast = (() => { st.cd = 99; step(1.5); return speed(); })(); r.heavier = slow < fast * 0.92;
    r.starOpenWater = !G.level.solidWorld(st.x, st.y);
    st.cd = 0; put(st.x, st.y); step(0.1); const again = st.held; P.inv = 0; G.damage({ x: P.x + 20, y: P.y, type: 'drifter' }); r.hurtDrops = again && !st.held;
    P.inv = 9; step(1.1); put(st.x, st.y); step(0.1); put(G.rift.x + 60, G.rift.y); st.x = P.x; st.y = P.y; step(0.1); r.starOpens = G.rift.open && st.set; step(1); r.starDescend = G.state === 'descending' || (put(G.rift.x, G.rift.y), step(0.1), G.state === 'descending');
    // dying with the star, and normal depths afterwards
    start('star', 5); put(G.star.x, G.star.y); step(0.1); G.player.hp = 1; G.player.inv = 0; G.damage({ x: 0, y: 0, type: 'lurker' }); step(1); r.deathOk = G.player.dead && !G.star.held;
    start(undefined, 4); r.normal = G.goal.id === 'shards' && !G.stones.length && !G.star && G.required > 0; G.enemies = [];
    while (G.levelShards < G.required) { put(G.shards[0].x, G.shards[0].y); step(1 / 30); } r.normalOpens = G.rift.open;
    return r;
  });
  // what it looks like: live, with rendering on
  await p.evaluate(() => { G.frame = realFrame; start('voices', 3); G.enemies.forEach((e) => (e.x += 9000)); }); await p.waitForTimeout(1500); await shot('220-voices-intro');
  await p.evaluate(() => { const s = G.stones[1]; G.player.x = s.x - 50; G.player.y = s.y + 30; G.cam.x = s.x; G.cam.y = s.y; }); await p.waitForTimeout(3200);
  await p.keyboard.press('Space'); await p.waitForTimeout(3500); await shot('221-voice-singing'); res.liveWake = await p.evaluate(() => G.stones[1].k > 0.2);
  await p.waitForTimeout(4200); await shot('222-voice-done'); res.hudVoices = /1\s*\/ 3/.test(await p.textContent('#hud-shards'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); res.pauseLine = /THREE VOICES/.test(await p.textContent('#pause-info'));
  await p.evaluate(() => { start('star', 5); G.enemies.forEach((e) => (e.x += 9000)); G.cam.x = G.player.x = G.star.x - 90; G.cam.y = G.player.y = G.star.y; }); await p.waitForTimeout(5200); await shot('223-star');
  await p.evaluate(() => { G.player.x = G.star.x; G.player.y = G.star.y; }); await p.waitForTimeout(500); await p.keyboard.down('KeyD'); await p.waitForTimeout(900); await shot('224-star-carried'); await p.keyboard.up('KeyD');
  res.hudStar = /Carry it to the Rift/.test(await p.textContent('#hud-shards'));
  await p.evaluate(() => { G.player.x = G.rift.x - 60; G.player.y = G.rift.y; G.star.x = G.player.x; G.star.y = G.player.y; G.player.r0 = 1; }); await p.waitForTimeout(250); await shot('225-star-rift');
  console.log(JSON.stringify(res)); console.log('ERRORS', errs.join('\n') || 'none');
  console.log('FAILED:', Object.keys(res).filter((k) => !res[k]).join() || 'none'); console.log('ALL PASS:', Object.values(res).every(Boolean) && !errs.length);
  await b.close();
})();
