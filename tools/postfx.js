// Post-processing layer: initializes, renders non-black frames, toggles cleanly from Settings,
// falls back to the plain 2D canvas when off, and shows ripples during a charged ping.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(600);
  const r = {};
  r.ok = await p.evaluate(() => Post.ok && Post.on && getComputedStyle(document.getElementById('fx')).display === 'block');
  await p.evaluate(() => { G.newRun(); G.startDepth(2); G.player.inv = 999; });
  await p.waitForTimeout(400);
  // looked at two frames after the ping: a ripple lives 0.35 s, so a fixed wait missed it on a busy machine
  r.ripples = await p.evaluate(() => new Promise((ok) => { G.player.chargeT = 1; G.firePing(1); requestAnimationFrame(() => requestAnimationFrame(() => ok((G.ripples || []).length > 0 && Post.impact > 0))); }));
  await p.screenshot({ path: path.join(__dirname, 'shots/120-postfx-on.png') });
  // the effect layer draws something (sample the composited page)
  const lum = async () => { const buf = await p.screenshot({ clip: { x: 340, y: 180, width: 600, height: 400 } }); return buf.length; };
  r.onBytes = await lum();
  // toggle off through the real Settings checkbox
  await p.evaluate(() => { G.pause(); UI.settingsBack = 'pause'; UI.show('settings'); });
  await p.click('#set-fx');
  r.off = await p.evaluate(() => !Post.on && document.getElementById('fx').style.display === 'none' && G.canvas.style.opacity === '1' && G.settings.fx === false);
  await p.evaluate(() => { UI.show('pause'); G.resume(); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, 'shots/121-postfx-off.png') });
  r.offBytes = await lum();
  // persisted, and back on
  r.persist = await p.evaluate(() => JSON.parse(localStorage.getItem('echodeep.settings') || localStorage.getItem('settings') || '{}').fx === false || Store.get('settings', {}).fx === false);
  await p.evaluate(() => { G.pause(); UI.show('settings'); });
  await p.click('#set-fx');
  r.backOn = await p.evaluate(() => Post.on && G.canvas.style.opacity === '0');
  r.notBlank = r.onBytes > 20000 && r.offBytes > 20000;
  console.log(JSON.stringify(r));
  console.log('ERRORS', errs.length ? errs : 'none');
  console.log('ALL PASS:', r.ok && r.ripples && r.off && r.persist && r.backOn && r.notBlank && !errs.length);
  await b.close();
})();
