// Camera feel: smoothed look-ahead (a dash doesn't jerk the view), a damped directional kick on
// damage that settles, a punch-in on close calls, a slight breathe-out while hunted, and no
// kick when screen shake is off. Runs through the real rAF loop.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  await p.evaluate(() => { G.newRun(); G.startDepth(2); G.player.inv = 999; for (const e of G.enemies) e.x += 9000; UI.show('hud'); });
  await p.waitForTimeout(400);
  const frames = (n, fn) => new Promise((res) => { const out = []; const f = () => { out.push(fn()); if (out.length < n) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); });
  const r = {};
  // 1. dash: per-frame change of the look-ahead stays small even though velocity jumps
  r.dash = await p.evaluate(async (src) => {
    const frames = eval(src); const pl = G.player;
    // a clear lane to the right: on some random caves the dash used to end in a wall
    { const lv = G.level; G.currents = []; for (let t = 0; t < 40000; t++) { const i = 3 + (Math.random() * (lv.W - 18) | 0), j = 3 + (Math.random() * (lv.H - 6) | 0); let ok = true; for (let k = -1; k < 13 && ok; k++) if (lv.solidAt(i + k, j) || lv.solidAt(i + k, j - 1) || lv.solidAt(i + k, j + 1)) ok = false; if (ok) { pl.x = i * lv.S; pl.y = j * lv.S; break; } }
      pl.vx = pl.vy = 0; G.cam.x = pl.x; G.cam.y = pl.y; G.cam.lx = 0; }
    const before = G.cam.lx;
    pl.vx = 900; pl.vy = 0; // a dash-sized velocity jump
    const xs = await frames(20, () => G.cam.lx);
    let maxStep = 0; for (let i = 1; i < xs.length; i++) maxStep = Math.max(maxStep, Math.abs(xs[i] - xs[i - 1]));
    return { before: +before.toFixed(1), after: +xs[xs.length - 1].toFixed(1), maxStep: +maxStep.toFixed(1) };
  }, frames.toString());
  await p.evaluate(() => { G.player.vx = G.player.vy = 0; });
  await p.waitForTimeout(1500);
  // 2. damage kick: displaced away from the source, then settles
  r.kick = await p.evaluate(async (src) => {
    const frames = eval(src); const pl = G.player; pl.inv = 0;
    G.damage({ type: 'drifter', x: pl.x - 30, y: pl.y });
    const ks = await frames(70, () => G.cam.kx);
    const peak = Math.max(...ks);
    return { peak: +peak.toFixed(1), end: +Math.abs(ks[ks.length - 1]).toFixed(2), hp: pl.hp };
  }, frames.toString());
  // 3. close call punch-in: zoom rises above baseline, then returns
  r.punch = await p.evaluate(async (src) => {
    const frames = eval(src); G.player.inv = 999;
    await new Promise((res) => setTimeout(res, 800));
    const base = G.zoomMul; G.closeCall({});
    const zs = await frames(30, () => G.zoomMul);
    await new Promise((res) => setTimeout(res, 1500));
    return { base: +base.toFixed(3), peak: +Math.max(...zs).toFixed(3), after: +G.zoomMul.toFixed(3) };
  }, frames.toString());
  // 4. hunted: a lurker hunting nearby makes the view breathe out
  r.hunt = await p.evaluate(async () => {
    const pl = G.player; const base = G.zoomMul;
    const e = G.enemies.find((x) => x.type === 'lurker');
    if (!e) return { skipped: true };
    const t0 = performance.now();
    await new Promise((res) => { const f = () => { e.x = pl.x + 260; e.y = pl.y; e.state = 'hunt'; e.timer = 0; e.lost = 0; e.stun = 1; if (performance.now() - t0 < 2500) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { base: +base.toFixed(3), hunted: +G.zoomMul.toFixed(3), huntZ: +G.huntZ.toFixed(2) };
  });
  await p.screenshot({ path: path.join(__dirname, 'shots/180-camera-hunted.png') });
  // 5. shake off: no kick
  r.noShake = await p.evaluate(async (src) => {
    const frames = eval(src); for (const e of G.enemies) e.x += 9000;
    await new Promise((res) => setTimeout(res, 1500));
    G.settings.shake = false; const pl = G.player; pl.inv = 0; pl.hp = 3;
    G.damage({ type: 'drifter', x: pl.x - 30, y: pl.y });
    const ks = await frames(20, () => Math.abs(G.cam.kx));
    G.settings.shake = true;
    return { peak: +Math.max(...ks).toFixed(2) };
  }, frames.toString());
  // 6. Rift glance: opening the Rift leans the view toward it, keeps you in frame, then hands back
  await p.evaluate(() => { G.player.hp = 3; G.player.inv = 999; G.cam.kx = G.cam.ky = G.cam.kvx = G.cam.kvy = 0; });
  r.glance = await p.evaluate(async () => {
    const pl = G.player, rf = G.rift;
    G.levelShards = G.required - 1;
    const s = G.shards.find((o) => !o.taken); s.x = pl.x; s.y = pl.y;
    const d0 = Math.hypot(G.cam.x - rf.x, G.cam.y - rf.y);
    let minD = d0, maxOff = 0, inFrame = true;
    const t0 = performance.now();
    await new Promise((res) => { const f = () => {
      const z = G.zoom * G.zoomMul, sx = (pl.x - G.cam.x) * z + G.w / 2, sy = (pl.y - G.cam.y) * z + G.h / 2;
      if (sx < 40 || sx > G.w - 40 || sy < 40 || sy > G.h - 40) inFrame = false;
      minD = Math.min(minD, Math.hypot(G.cam.x - rf.x, G.cam.y - rf.y)); maxOff = Math.max(maxOff, Math.hypot(G.cam.x - pl.x, G.cam.y - pl.y));
      if (performance.now() - t0 < 1100) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { open: rf.open, d0: Math.round(d0), minD: Math.round(minD), maxOff: Math.round(maxOff), inFrame };
  });
  await p.screenshot({ path: path.join(__dirname, 'shots/181-rift-glance.png') });
  await p.waitForTimeout(2200);
  r.glance.after = await p.evaluate(() => ({ glance: !!G.glance, off: Math.round(Math.hypot(G.cam.x - G.player.x - G.cam.lx, G.cam.y - G.player.y - G.cam.ly)) }));
  const ok = {
    glance: r.glance.open && r.glance.minD < r.glance.d0 - 60 && r.glance.maxOff > 80 && r.glance.inFrame && !r.glance.after.glance && r.glance.after.off < 30,
    dashSmooth: r.dash.maxStep < 30 && r.dash.after > r.dash.before + 40,
    kick: r.kick.peak > 8 && r.kick.peak < 60 && r.kick.end < 1.5,
    punch: r.punch.peak > r.punch.base + 0.03 && Math.abs(r.punch.after - r.punch.base) < 0.02,
    hunt: r.hunt.skipped || (r.hunt.huntZ > 0.8 && r.hunt.hunted < r.hunt.base - 0.04),
    noShake: r.noShake.peak < 0.5,
    errors: errs.length === 0,
  };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
