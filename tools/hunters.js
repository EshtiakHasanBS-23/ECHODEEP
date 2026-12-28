// Hunters' body language: every mood looks different, tells show early enough to act on, drawing
// never changes the simulation, unseen hunters stay unseen, and it all stays cheap.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 1200, height: 760 } }), errs = [];
  p.setDefaultTimeout(15000); p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(400); await p.click('#btn-play'); await p.waitForTimeout(500);
  const o = await p.evaluate(() => {
    const frame = G.frame; G.frame = () => {}; // hold the live game while we inspect
    const P = G.player, o = {}, c = document.createElement('canvas'); c.width = 240; c.height = 180; const g = c.getContext('2d', { willReadFrequently: true });
    const make = (t, m) => { const e = t === 'lurker' ? new Lurker(500, 500, 4) : t === 'eel' ? new Eel(P.x, P.y, G) : new Shade(500, 500); e.x = e.y = 500; e.t = 3; e.facing = 0; e.reveal = 1; e.alert = 0; e.seedless = 1; if (e.body) e.body.forEach((q, i) => { q.x = 500 - i * 7; q.y = 500 + Math.sin(i * 0.55) * 7; }); set(e, t, m); return e; };
    const set = (e, t, m) => { e.stun = 0; e.atk = null; e.calm = 0; e.tx = 620; e.ty = 450; if (m === 'stun') e.stun = 1; else if (t === 'lurker' && ['wind', 'lunge', 'recover'].includes(m)) { e.state = 'hunt'; e.atk = m; e.atkT = 0.2; } else if (m === 'calm') { e.state = 'patrol'; e.calm = 1; } else e.state = m; if (m === 'feed') e.target = { x: 620, y: 450 }; };
    const step = (e, n) => { for (let i = 0; i < n; i++) { G.time += 1 / 60; Hunters.pose(e, G); } };
    const shot = (e) => { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#071524'; g.fillRect(0, 0, 240, 180); g.save(); g.translate(120 - 500, 90 - 500); e.draw(g, G); g.restore(); return g.getImageData(0, 0, 240, 180).data; };
    const diff = (a, b) => { let n = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 60) n++; return n; };
    const home = [P.x, P.y]; P.x = 620; P.y = 450;
    const sets = { lurker: Hunters.LURKER, eel: Hunters.EEL, shade: Hunters.SHADE }, twins = []; let bare = 1e9;
    for (const t in sets) { const pics = Object.keys(sets[t]).map((m) => { const e = make(t, m), t0 = (G.time = 100); step(e, 120); e.t = 3; e.pose.beatT = 1; return [m, shot(e)]; }); for (let i = 0; i < pics.length; i++) for (let j = 0; j < i; j++) { const d = diff(pics[i][1], pics[j][1]); bare = Math.min(bare, d); if (d < 180) twins.push(t + ':' + pics[i][0] + '=' + pics[j][0] + ' ' + d); } }
    o.everyMoodLooksDifferent = twins.length === 0; o._twins = twins; o._closest = bare;
    // from calm to a full tell in under 0.2 s (the tells last 0.5–0.65 s)
    const tell = (t, from, m, k) => { const e = make(t, from); step(e, 90); set(e, t, m); const a = e.pose[k]; step(e, 12); return (e.pose[k] - a) / (sets[t][m][k] - a); };
    o._tells = [tell('lurker', 'hunt', 'wind', 'pull'), tell('eel', 'patrol', 'coil', 'coil'), tell('shade', 'stalk', 'windup', 'spots')].map((x) => +x.toFixed(2)); o.tellsAreQuick = o._tells.every((x) => x > 0.85);
    // drawing must not touch anything the game reads
    const sim = (e) => JSON.stringify({ ...e, pose: 0 }); o.drawingChangesNothing = true;
    for (const t in sets) for (const m in sets[t]) { const e = make(t, m); step(e, 5); const a = sim(e); for (let i = 0; i < 20; i++) { G.time += 1 / 60; shot(e); } if (sim(e) !== a) { o.drawingChangesNothing = false; o._touched = t + ' ' + m; } }
    // the eel's biting end is drawn where it really is, even coiled
    { const e = make('eel', 'coil'); step(e, 60); const S = Hunters.spine(e, e.pose); o.eelHeadHonest = [0, 1, 2, 3].every((i) => Math.hypot(S[i].x - e.body[i].x, S[i].y - e.body[i].y) < 1); }
    // unheard: a lurker is only its lure, an eel only its eyes
    { const lit = (t, m) => { const e = make(t, m); e.reveal = 0; step(e, 60); const a = shot(e); const d0 = g.getImageData(0, 0, 1, 1).data; let n = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - d0[0]) + Math.abs(a[k + 1] - d0[1]) + Math.abs(a[k + 2] - d0[2]) > 40) n++; const e2 = make(t, m); step(e2, 60); const s = shot(e2); let f = 0; for (let k = 0; k < s.length; k += 4) if (Math.abs(s[k] - d0[0]) + Math.abs(s[k + 1] - d0[1]) + Math.abs(s[k + 2] - d0[2]) > 40) f++; return n / f; }; o._unseen = [lit('lurker', 'idle'), lit('eel', 'patrol')].map((x) => +x.toFixed(2)); o.unseenStaysUnseen = o._unseen.every((x) => x < 0.45); }
    // turning round rolls it over; it never ends up belly-up
    { const e = make('lurker', 'idle'); step(e, 30); e.facing = Math.PI; step(e, 4); const mid = e.pose.flip; step(e, 60); o.rollsOver = mid < 0.95 && mid > -0.9 && e.pose.flip < -0.95; }
    { const es = ['lurker', 'eel', 'shade'].map((t) => make(t, Object.keys(sets[t])[3])); const t0 = performance.now(); for (let i = 0; i < 300; i++) { G.time += 1 / 60; for (const e of es) e.draw(g, G); } g.getImageData(0, 0, 1, 1); o._msForThree = +((performance.now() - t0) / 300).toFixed(3); o.cheap = o._msForThree < 1.5; }
    // the Warden and the Drifter pose from their own clocks
    { const big = document.createElement('canvas'); big.width = 620; big.height = 260; const bg = big.getContext('2d', { willReadFrequently: true });
      const snap = (e, x) => { bg.globalAlpha = 1; bg.globalCompositeOperation = 'source-over'; bg.fillStyle = '#071524'; bg.fillRect(0, 0, 620, 260); bg.save(); bg.translate(x - 500, 130 - 500); e.draw(bg, G); bg.restore(); return bg.getImageData(0, 0, 620, 260).data; };
      const lit = (d) => { let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - 7) + Math.abs(d[k + 1] - 21) + Math.abs(d[k + 2] - 36) > 40) n++; return n; };
      const setW = (e, m) => { e.state = m === 'hunt' || m === 'bite' ? 'hunt' : 'roam'; G.finaleT = m === 'still' ? 5 : 0; P.dead = false; P.inv = m === 'sated' ? 2 : 0; P.x = m === 'bite' || m === 'sated' ? 650 : 5000; P.y = 500; };
      const ward = (m, n = 150) => { const e = new Warden(500, 500); e.t = 3; e.reveal = 1; e.moanT = 5; e.body.forEach((q, i) => { q.x = 500 - i * 15.6; q.y = 500 + Math.sin(i * 0.3) * 14; }); if (m === 'sated') { setW(e, 'bite'); Hunters.pose(e, G); } setW(e, m); for (let i = 0; i < n; i++) { e.t += 1 / 60; Hunters.pose(e, G); } return e; };
      const moods = Object.keys(Hunters.WARDEN), pics = moods.map((m) => { const e = ward(m); e.t = 9; e.pose.at = 9; e.pose.beatT = 1.2; e.pose.strokeT = 1; const right = e.pose.mood === m; setW(e, m); return [right, snap(e, 500)]; });
      o.wardenMoods = pics.every((q) => q[0]); o._wardenDiff = Math.min(...pics.flatMap((a, i) => pics.slice(0, i).map((b) => diff(a[1], b[1])))); o.wardenMoodsDiffer = o._wardenDiff > 400;
      { const e = ward('roam'); setW(e, 'bite'); const a = e.pose.jaw; for (let i = 0; i < 15; i++) { e.t += 1 / 60; Hunters.pose(e, G); } o._maw = +((e.pose.jaw - a) / (1.1 - a)).toFixed(2); o.mawOpensFast = o._maw > 0.85; }
      { const e = ward('hunt'), whole = lit(snap(e, 500)); e.reveal = 0; const eyes = lit(snap(e, 500)); o._wardenLit = [whole, eyes]; o.unheardWardenIsEyes = eyes < whole * 0.2; }
      { const e = ward('hunt'), a = sim(e); for (let i = 0; i < 20; i++) snap(e, 500); o.wardenUntouched = sim(e) === a; }
      const jelly = (px, vx, vy, st) => { const e = new Drifter(500, 500); e.t = 1; e.vx = vx; e.vy = vy; e.reveal = 1; e.stun = st || 0; P.x = px; P.y = 500; for (let i = 0; i < 120; i++) { e.t += 1 / 60; snapless(e); } return e; };
      const tiny = document.createElement('canvas').getContext('2d'), snapless = (e) => e.draw(tiny, G); setW({}, 'roam'); G.state = 'play';
      o.jellyLeans = jelly(5000, 40, 0).pose.tilt > 1 && jelly(5000, -40, 0).pose.tilt < -1 && Math.abs(jelly(5000, 0, -40).pose.tilt) < 0.05;
      o.jellyWarns = jelly(560, 0, -40).pose.flare > 0.9 && jelly(5000, 0, -40).pose.flare === 0;
      { const e = jelly(560, 10, -30), a = sim(e); snapless(e); o.jellyUntouched = sim(e) === a; }
      { const e = ward('hunt'), js = Array.from({ length: 25 }, () => jelly(5000, 10, -30)); const time = (f) => { const t0 = performance.now(); for (let i = 0; i < 100; i++) f(); bg.getImageData(0, 0, 1, 1); return +((performance.now() - t0) / 100).toFixed(2); }; o._msWarden = time(() => { e.t += 1 / 60; e.draw(bg, G); }); o._ms25Jellies = time(() => js.forEach((j) => { j.t += 1 / 60; j.draw(bg, G); })); o.bigOnesCheap = o._msWarden < 2 && o._ms25Jellies < 4; }
      G.finaleT = 0; P.inv = 1e9; }
    P.x = home[0]; P.y = home[1];
    G.frame = frame; return o;
  });
  // in the live game: a real ping wakes a real lurker, and it shows
  await p.evaluate(() => { const P = G.player; P.inv = 1e9; const e = new Lurker(P.x + 40, P.y, 3); let best = null; const lv = G.level; for (let a = 0; a < 60; a++) for (const d of [230, 260, 290]) { const x = P.x + Math.cos(a / 9.55) * d, y = P.y + Math.sin(a / 9.55) * d; if (!best && lv.surfaceDist && !lv.solidWorld(x, y)) best = [x, y]; } e.x = e.homeX = best[0]; e.y = e.homeY = best[1]; e.update = ((u) => function (dt, g) { this.reveal = 1; u.call(this, dt, g); })(e.update); G.enemies = [e]; window.lk = e; });
  await p.waitForTimeout(500); const calm = await p.evaluate(() => lk.pose && [lk.pose.mood, lk.pose.rise]);
  await p.keyboard.press('Space'); await p.waitForFunction(() => lk.pose && lk.pose.mood !== 'idle'); await p.waitForTimeout(350); const woke = await p.evaluate(() => [lk.pose.mood, lk.pose.rise]);
  o.pingRousesIt = !!calm && woke[1] > calm[1] + 0.2; o._live = [calm, woke];
  await p.screenshot({ path: path.join(__dirname, 'shots/229-hunter-live.png') });
  o.noErrors = !errs.length; if (errs.length) console.log(errs.slice(0, 3));
  console.log(JSON.stringify(o)); console.log('ALL PASS:', Object.entries(o).filter(([k]) => k[0] !== '_').every(([, v]) => v === true)); await b.close();
})();
