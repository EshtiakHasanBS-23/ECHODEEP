// Touch controls: virtual stick moves the player, PING (tap + hold), DASH, pause.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await b.newContext({ viewport: { width: 900, height: 520 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  await p.tap('#btn-play'); await p.waitForTimeout(800);
  const res = {};
  res.touchClass = await p.evaluate(() => document.body.classList.contains('touch'));
  res.layerVisible = await p.evaluate(() => getComputedStyle(document.getElementById('touch')).display !== 'none');
  // drag stick to the right
  const x0 = await p.evaluate(() => G.player.x);
  await touch('touchStart', [[200, 300]]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[200 + i * 10, 300]]); await p.waitForTimeout(16); }
  await p.waitForTimeout(700);
  res.axis = await p.evaluate(() => Input.touch.ax);
  await p.screenshot({ path: path.join(__dirname, 'shots/90-touch.png') });
  await touch('touchEnd', []);
  await p.waitForTimeout(100);
  res.moved = (await p.evaluate(() => G.player.x)) - x0 > 40;
  res.stickReleased = await p.evaluate(() => Input.touch.ax === 0);
  // tap PING
  const box = await p.$eval('#tping', (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await touch('touchStart', [box]); await p.waitForTimeout(80); await touch('touchEnd', []); await p.waitForTimeout(200);
  res.pinged = await p.evaluate(() => G.run.pings === 1);
  // hold PING ~1.1s for a charged ping
  await p.waitForTimeout(400);
  await touch('touchStart', [box]); await p.waitForTimeout(1100);
  const charging = await p.evaluate(() => G.player.charging);
  await touch('touchEnd', []); await p.waitForTimeout(200);
  res.chargedPing = charging && (await p.evaluate(() => G.run.pings === 2));
  // DASH
  const dbox = await p.$eval('#tdash', (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await touch('touchStart', [dbox]); await p.waitForTimeout(60);
  res.dashed = await p.evaluate(() => G.player.dashCd > 0);
  await touch('touchEnd', []);
  // pause
  const pbox = await p.$eval('#tpause', (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await touch('touchStart', [pbox]); await p.waitForTimeout(60); await touch('touchEnd', []); await p.waitForTimeout(200);
  res.paused = await p.evaluate(() => G.state === 'pause');
  res.layerHiddenInPause = await p.evaluate(() => getComputedStyle(document.getElementById('touch')).display === 'none');
  await p.tap('#btn-resume'); await p.waitForTimeout(200);
  res.resumedByTap = await p.evaluate(() => G.state === 'play');
  console.log(JSON.stringify(res));
  console.log('ALL PASS:', Object.values(res).every((v) => v === true || (typeof v === 'number' && v > 0.5)));
  // desktop must NOT show the touch layer
  const d = await b.newPage();
  await d.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); });
  await d.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await d.waitForTimeout(500);
  await d.click('#btn-play'); await d.waitForTimeout(500);
  console.log('desktop hides touch layer:', await d.evaluate(() => getComputedStyle(document.getElementById('touch')).display === 'none'));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
