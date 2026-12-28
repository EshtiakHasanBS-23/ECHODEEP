// The creature's body language: each situation reaches its pose through real play, poses let go
// again, the eyes never point out a hunter you can't see, and none of it touches the simulation.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const o = {}, real = G.frame; G.frame = () => {};
    const cv = document.createElement('canvas'); cv.width = cv.height = 200; const cx = cv.getContext('2d');
    const step = (n) => { for (let i = 0; i < n; i++) { G.time += 1 / 60; G.update(1 / 60); G.player.pose && 0; Creature.update(G, G.player); Input.pressed = {}; } return G.player.pose; };
    const start = () => { G.forceGoal = 'shards'; G.newRun(); G.enemies = []; G.currents = []; G.crystals = []; Input.keys = {}; G.depthStartT = G.time - 10;
      const lv = G.level; for (let t = 0; t < 20000; t++) { const i = Math.random() * lv.W | 0, j = Math.random() * lv.H | 0; if (i > 6 && j > 6 && lv.clearance(i, j, 4)) { G.player.x = i * lv.S; G.player.y = j * lv.S; break; } } G.shards.forEach((s) => (s.known = false)); step(2); };
    start(); o.rest = step(20).curl < 0.5; o.hides = step(150).curl > 0.9; Input.keys.KeyD = true; o.unfolds = step(30).curl < 0.2;
    start(); Input.keys.Space = true; Input.pressed.Space = true; const c = step(60); o.swells = c.puff > 0.8; Input.keys.Space = false; const pings = G.run.pings; let sang = 0; for (let i = 0; i < 20; i++) sang = Math.max(sang, step(1).sing); o.sings = G.run.pings > pings && sang > 0.8; o.settles = step(40).puff < 0.05;
    start(); Input.keys.KeyD = true; step(5); Input.pressed.ShiftLeft = true; o.dashes = step(4).dash > 0.5;
    start(); { const s = G.shards[0]; s.x = G.player.x; s.y = G.player.y; let j = 0; for (let i = 0; i < 30; i++) j = Math.max(j, step(1).joy); o.delights = j > 0.8; o.calmsDown = step(90).joy === 0; }
    start(); G.player.inv = 0; G.damage({ type: 'eel', x: G.player.x + 20, y: G.player.y }); G.hitStopT = 0; { let h = 0; for (let i = 0; i < 40; i++) h = Math.max(h, step(1).hurt); o.flinches = h > 0.8; } G.player.hp = 1; o.weakens = step(120).weak > 0.8; G.player.hp = 3; o.mends = step(120).weak < 0.1;
    // hunted: afraid either way, but it only stares at a hunter you could see yourself
    start(); const L = new Lurker(G.player.x, G.player.y - 200, 3); G.enemies = [L];
    const hold = (rev) => { for (let i = 0; i < 40; i++) { L.x = G.player.x; L.y = G.player.y - 200; L.vx = L.vy = 0; L.state = 'hunt'; L.stun = 0; L.reveal = rev; G.time += 1 / 60; Creature.update(G, G.player); } return G.player.pose; };
    G.player.facing = 0; G.shards = []; // a shard close by would rightly draw its eye
     let q = hold(0); o.dread = q.fear > 0.3; o.keepsSecret = q.look < 0.05; q = hold(1); o.stares = q.look > 0.9 && q.gy < -0.9;
    G.enemies = []; G.time += 0.02; for (let i = 0; i < 240; i++) { G.time += 1 / 60; Creature.update(G, G.player); } o.recovers = G.player.pose.fear < 0.05;
    // the same dive with and without it: identical to the last digit
    const dive = (on) => { let s = 99; const R = Math.random; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; G.time = 100; G.newRun(true); Input.keys = { KeyD: true }; for (let i = 0; i < 400; i++) { G.time += 1 / 60; if (i % 90 === 0) Input.pressed.Space = true; G.update(1 / 60); if (on) { const z = Creature.update(G, G.player); Creature.draw(cx, G.player, z, G.form(), G.time); } Input.pressed = {}; } Math.random = R; Input.keys = {}; return JSON.stringify([G.player.x, G.player.y, G.player.hp, G.run.score, G.enemies.map((e) => [e.x, e.y])]); };
    o.untouched = dive(true) === dive(false);
    // cost, and every form drawn in extreme poses without a bad value
    start(); const z = step(5), t = performance.now(); let bad = 0; const el = cx.ellipse.bind(cx); cx.ellipse = (...a) => { if (a.some((v) => !isFinite(v) || (v < 0 && a.indexOf(v) > 1 && a.indexOf(v) < 4))) bad++; el(...a); };
    for (let i = 0; i < 600; i++) { for (const k of ['puff', 'curl', 'fear', 'dash', 'joy', 'hurt', 'sing', 'weak', 'blink']) z[k] = Math.random() < 0.5 ? 0 : Math.random(); z.turn = Math.random() * 2 - 1; cx.save(); cx.translate(100, 100); Creature.draw(cx, G.player, z, FORMS[i % FORMS.length], i); cx.restore(); }
    o.cheap = (performance.now() - t) / 600 < 0.5; o.finite = bad === 0;
    G.frame = real; G.state = 'menu'; document.body.innerHTML = '<canvas id=c width=1800 height=560 style="width:900px;height:280px;background:#04121f">'; const g = document.querySelector('#c').getContext('2d');
    FORMS.forEach((F, i) => ['rest', 'fear', 'joy'].forEach((k, j) => { const q = Creature.fresh(); if (k !== 'rest') q[k] = 0.7; g.save(); g.translate(150 + i * 290, 100 + j * 170); g.scale(6, 6); Creature.draw(g, { speedNow: 60, t: 1, x: 0, y: 0 }, q, F, 1); g.restore(); }));
    return o;
  });
  await p.waitForTimeout(100); await p.screenshot({ path: path.join(__dirname, 'shots/221-creature-forms.png'), clip: { x: 0, y: 0, width: 900, height: 280 } });
  const ok = { ...r, errors: !errs.length };
  console.log(JSON.stringify(ok)); console.log('ERRORS', errs.join('\n') || 'none'); console.log('ALL PASS:', Object.values(ok).every(Boolean)); await b.close();
})();
