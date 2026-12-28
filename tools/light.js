// Light: the brightest things in the game keep their colour instead of burning to white, light
// rays end on the rock face you see, and light inside stone fades rather than ending in a cut.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }); const errs = [], out = {};
  const page = async () => { const p = await b.newPage({ viewport: { width: 1000, height: 640 } }); p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false, map: false })); }); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(400); return p; };
  for (const k of ['ring', 'flare']) {
    const p = await page();
    await p.evaluate((k) => { G.forceGoal = 'shards'; G.newRun(true); G.run.daily = 'light'; G.startDepth(3); document.querySelector('#intro').style.display = 'none'; G.enemies = []; G.player.inv = 999; const c = G.crystals[0], lv = G.level; let q; for (const R of [60, 80, 45, 100]) for (let a = 0; a < 6.28 && !q; a += 0.2) { const X = c.cx + Math.cos(a) * R, Y = c.cy + Math.sin(a) * R; if (!lv.solidWorld(X, Y) && lv.los(X, Y, c.cx, c.cy)) q = [X, Y]; } G.player.x = q[0]; G.player.y = q[1]; G.cam.x = c.cx; G.cam.y = c.cy; if (k === 'flare') { c.cd = 99; G.flares.push(new Flare(c.cx, c.cy, 0, 0)); } window.__c = c; }, k);
    await p.waitForTimeout(200);
    if (k === 'ring') await p.waitForFunction(() => { if (window.__c.ring > 0.85) return true; if (!G.pings.length) { G.player.pingCd = 0; G.firePing(0.4); } return false; }, null, { polling: 30 });
    const at = await p.evaluate(() => { const z = G.zoom * (G.zoomMul || 1); return [(window.__c.cx - G.cam.x) * z + G.w / 2, (window.__c.cy - G.cam.y) * z + G.h / 2]; });
    const file = path.join(__dirname, `shots/222-light-${k}.png`), png = await p.screenshot({ path: file, clip: { x: Math.max(0, at[0] - 100), y: Math.max(0, at[1] - 100), width: 200, height: 200 } });
    out[k] = await p.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const D = x.getImageData(0, 0, 200, 200).data; let white = 0, r = 0, bl = 0, lit = 0; for (let k = 0; k < D.length; k += 4) { if (Math.min(D[k], D[k + 1], D[k + 2]) > 235) white++; if (Math.max(D[k], D[k + 2]) > 150) { lit++; r += D[k]; bl += D[k + 2]; } } return { white, lit, warmth: +(r / bl).toFixed(2) }; }, 'data:image/png;base64,' + png.toString('base64'));
    await p.close();
  }
  const p = await page();
  out.rays = await p.evaluate(() => { let n = 0, off = 0, slow = 0; G.newRun(); for (const d of [1, 3, 6]) { G.startDepth(d); const lv = G.level; for (const q of lv.spawnPoints(30, 4, 100, 1)) { const t0 = performance.now(); for (let a = 0; a < 6.28; a += 0.13) { const dx = Math.cos(a), dy = Math.sin(a), t = lv.surfaceDist(q.x, q.y, dx, dy, 260); if (t >= 259) continue; n++; let near = false; for (let e = -8; e <= 8; e += 2) if (lv.solidWorld(q.x + dx * (t + e), q.y + dy * (t + e)) !== lv.solidWorld(q.x + dx * (t + e - 2), q.y + dy * (t + e - 2))) near = true; if (!near) off++; } slow = Math.max(slow, performance.now() - t0); } } return { n, off: +(off / n).toFixed(3), ms: +slow.toFixed(2) }; });
  const ok = { crystalKeepsColour: out.ring.white < 60, crystalLit: out.ring.lit > 300, crystalBlue: out.ring.warmth < 0.85, flareKeepsColour: out.flare.white < 250, flareWarm: out.flare.warmth > out.ring.warmth * 1.2, raysMeetTheRock: out.rays.n > 500 && out.rays.off < 0.08, raysCheap: out.rays.ms < 5, errors: !errs.length };
  console.log(JSON.stringify(out)); console.log(JSON.stringify(ok)); console.log('ERRORS', errs.join('\n') || 'none'); console.log('ALL PASS:', Object.values(ok).every(Boolean)); await b.close();
})();
