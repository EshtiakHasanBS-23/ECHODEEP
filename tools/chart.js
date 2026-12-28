// The map: only heard rock is drawn, smooth, in a panel nothing shows through; M opens the full
// chart while the sea keeps moving; a hit or a pause closes it; the corner map steps aside for
// things behind it but never for something you haven't seen; touch can open it by tapping.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), url = 'file://' + path.resolve(__dirname, '..', 'index.html');
  const shot = (p, n) => p.screenshot({ path: path.join(__dirname, 'shots', n) });
  const boot = async (o) => { const c = await b.newContext(o), p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); }); await p.goto(url); await p.waitForTimeout(400); return p; };
  const errs = [], o = {}, on = (p, id) => p.evaluate((i) => document.getElementById(i).classList.contains('on'), id);
  const ink = (p, id) => p.evaluate((i) => { const c = document.querySelector('#' + i + ' canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 150) n++; return n / (d.length / 4); }, id);
  const p = await boot({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
  o.offInMenu = !(await on(p, 'map'));
  await p.click('#btn-play'); await p.waitForTimeout(600);
  await p.evaluate(() => { G.enemies.length = 0; G.player.inv = 1e9; });
  o.cornerOn = await on(p, 'map'); const before = await ink(p, 'map');
  await p.keyboard.press('Space'); await p.waitForTimeout(1300);
  o.pingAddsRock = (await ink(p, 'map')) > before * 1.15;
  // every drawn stretch must be next to rock that has been heard, and everything heard must be drawn
  o.onlyHeard = await p.evaluate(() => { Chart.t = 0; Chart.layer(G.level, G.depthCfg.wall); const lv = G.level, M = lv.mem, W = lv.W; let bad = 0, n = 0; for (const c of lv.chunks) for (let q = c.a; q < c.b; q++) { const k = Math.min(lv.H - 2, (lv.py[q] / lv.S) | 0) * W + Math.min(W - 2, (lv.px[q] / lv.S) | 0), h = Math.max(M[k], M[k + 1], M[k + W], M[k + W + 1]) > 0.05; if (h !== !!Chart.done[q]) bad++; n += h; } return bad === 0 && n > 50 && n < lv.px.length; });
  await shot(p, '224-map-corner.png');
  await p.keyboard.press('m'); await p.waitForTimeout(400);
  o.mOpens = (await on(p, 'chart')) && !(await on(p, 'map')) && (await ink(p, 'chart')) > 0.001;
  const t0 = await p.evaluate(() => G.levelTime); await p.waitForTimeout(400); o.seaKeepsMoving = (await p.evaluate(() => G.levelTime)) > t0 + 0.2;
  await p.keyboard.press('m'); await p.waitForTimeout(250); o.mCloses = !(await on(p, 'chart')) && (await on(p, 'map'));
  await p.keyboard.press('m'); await p.waitForTimeout(150); await p.evaluate(() => { G.player.inv = 0; G.damage({ x: G.player.x - 9, y: G.player.y, type: 'jelly' }); }); await p.waitForTimeout(250); o.hitCloses = !(await on(p, 'chart'));
  await p.evaluate(() => { G.player.inv = 1e9; });
  await p.keyboard.press('m'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(250); o.pauseCloses = !(await on(p, 'chart')) && (await p.evaluate(() => G.state === 'pause'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  // something behind the corner map
  const fade = (seen) => p.evaluate(async (seen) => { const r = document.getElementById('map').getBoundingClientRect(), z = () => G.zoom * (G.zoomMul || 1); const e = { type: 'x', reveal: seen, update() {}, draw() {}, r: 1, get x() { return G.cam.x + (r.left + 90 - G.w / 2) / z(); }, get y() { return G.cam.y + (r.top + 60 - G.h / 2) / z(); } }; const keep = G.shards, rift = G.rift.known; G.shards = []; G.rift.known = false; Chart.fade = 1; const box = document.getElementById('map'), cv = Chart; const E = G.enemies; for (let i = 0; i < 60; i++) { G.enemies = [e]; cv.tick(1 / 60); } G.enemies = E; G.shards = keep; G.rift.known = rift; return +box.style.opacity; }, seen);
  o.stepsAside = (await fade(1)) < 0.3; o.keepsSecrets = (await fade(0)) > 0.95;
  await p.evaluate(() => { G.settings.map = false; }); await p.waitForTimeout(150); const off = !(await on(p, 'map')); await p.keyboard.press('m'); await p.waitForTimeout(200); o.settingHidesCornerOnly = off && (await on(p, 'chart')); await p.keyboard.press('m'); await p.waitForTimeout(200);
  // cost of a frame of map on a fully charted, deep cave
  o.cheap = await p.evaluate(() => { G.settings.map = true; G.level.mem.fill(1); Chart.t = 0; let t = performance.now(); Chart.tick(1 / 60); const first = performance.now() - t; t = performance.now(); for (let i = 0; i < 200; i++) Chart.tick(1 / 60); const ms = (performance.now() - t) / 200; window.cost = [first, ms]; return ms < 1; });
  const cost = await p.evaluate(() => cost.map((x) => +x.toFixed(2)));
  await p.evaluate(() => { const lv = G.level; for (let k = 0; k < lv.mem.length; k++) lv.mem[k] = k % lv.W < lv.W * 0.6 ? 1 : 0; Chart.lv = null; G.rift.known = true; for (const s of G.shards) s.known = true; });
  await p.keyboard.press('m'); await p.waitForTimeout(500); o.fullChartShown = await on(p, 'chart'); await shot(p, '225-chart-full.png'); await p.keyboard.press('m'); await p.waitForTimeout(200);
  await p.evaluate(() => { G.player.hp = 1; G.player.inv = 0; G.damage({ x: G.player.x - 9, y: G.player.y, type: 'jelly' }); });
  await p.waitForFunction(() => UI.current === 'dead', null, { timeout: 9000 }); await p.waitForTimeout(900); await shot(p, '226-chart-dead.png');
  o.endMap = await p.evaluate(() => { const c = document.getElementById('dead-map'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 150) n++; return n > 500; });
  const q = await boot({ viewport: { width: 900, height: 520 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await q.tap('#btn-play'); await q.waitForTimeout(700); await q.tap('#tping'); await q.waitForTimeout(900); await shot(q, '227-map-touch.png');
  await q.tap('#map'); await q.waitForTimeout(300); o.tapOpens = await on(q, 'chart'); await shot(q, '228-chart-touch.png');
  await q.tap('#chart'); await q.waitForTimeout(300); o.tapCloses = !(await on(q, 'chart'));
  o.noErrors = !errs.length; if (errs.length) console.log(errs.slice(0, 3));
  console.log(JSON.stringify(o), 'ms first/each', cost.join('/')); console.log('ALL PASS:', Object.values(o).every(Boolean)); await b.close();
})();
