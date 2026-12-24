// Charge hum lifecycle: starts while Space is held, glints at full, stops on release, and
// fades by itself if the game stops driving it (pause mid-charge). The AudioContext is
// stubbed as "running" so the real engine code paths execute headless.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] }); // silent sink: the audio clock must run even when the machine's speakers are asleep; the stubbed 'running' state means the game never calls resume()
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => {
    const Real = window.AudioContext;
    window.AudioContext = function () { const c = new Real(); c.resume().catch(() => {}); Object.defineProperty(c, 'state', { get: () => 'running' }); return c; };
  });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  await p.evaluate(() => { Sound.init(); G.newRun(); G.startDepth(1); G.player.inv = 999; for (const e of G.enemies) e.x += 9000; UI.show('hud'); });
  await p.waitForTimeout(400);
  const hum = () => p.evaluate(() => Sound.mixInfo().hum);
  const r = {};
  await p.keyboard.down('Space'); await p.waitForTimeout(400);
  r.charging = await hum();
  await p.waitForTimeout(900);
  r.full = await hum();
  const pings = await p.evaluate(() => G.run.pings);
  await p.keyboard.up('Space'); await p.waitForTimeout(250);
  r.released = await hum(); r.fired = (await p.evaluate(() => G.run.pings)) === pings + 1;
  await p.waitForTimeout(1500);
  await p.keyboard.down('Space'); await p.waitForTimeout(500);
  r.again = await hum();
  await p.evaluate(() => G.pause()); await p.waitForTimeout(500);
  r.paused = await hum();
  await p.keyboard.up('Space');
  // each depth selects its own ambience set
  r.amb = await p.evaluate(() => [1, 2, 3, 4, 5, 6, 7, 8, 11].map((d) => { Sound.setBiome(d); return Sound.ambInfo().biome; }));
  const ok = { ambPerDepth: new Set(r.amb.slice(0, 8)).size === 8 && !!r.amb[8], starts: r.charging > 0.005, louderFull: r.full > r.charging, stopsOnRelease: r.released < 0.003 && r.fired, restarts: r.again > 0.005, fadesOnPause: r.paused < 0.003, errors: errs.length === 0 };
  console.log(JSON.stringify(r)); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
