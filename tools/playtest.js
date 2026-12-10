// Automated play-test: drives the real game in Chromium, takes screenshots,
// and fails loudly on console errors. Usage: node playtest.js [scenario]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.addInitScript(() => { try { localStorage.setItem('echodeep.prologueSeen', 'true'); } catch (e) {} });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + e.stack));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const log = async (label) => console.log(label, JSON.stringify(await ev(() => ({
    state: G.state, hp: G.player && G.player.hp, depth: G.run && G.run.depth, shards: G.levelShards, req: G.required,
    total: G.shards.length, enemies: G.enemies.length, pings: G.pings.length, px: G.player && Math.round(G.player.x), py: G.player && Math.round(G.player.y),
  }))));

  await shot('01-menu');
  // FPS on menu
  const fps = await ev(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  console.log('menu fps', fps);

  await page.click('#btn-howto'); await sleep(400); await shot('02-howto');
  await page.click('#btn-howto-back'); await sleep(300);
  await page.click('#btn-settings'); await sleep(400); await shot('03-settings');
  await page.click('#btn-settings-back'); await sleep(300);

  await page.click('#btn-play'); await sleep(800);
  await log('after play');
  await shot('04-start');
  await sleep(1200);
  // quick ping
  await page.keyboard.press('Space'); await sleep(450); await shot('05-ping');
  // swim a bit
  await page.keyboard.down('KeyD'); await sleep(900); await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyS'); await sleep(400); await page.keyboard.up('KeyS');
  await log('after swim');
  // charged ping
  await page.keyboard.down('Space'); await sleep(1100); await page.keyboard.up('Space'); await sleep(700);
  await shot('06-bigping');
  await sleep(1200); await shot('07-bigping-late');
  // flare
  await page.keyboard.press('KeyF'); await sleep(900); await shot('08-flare');
  // dash
  await page.keyboard.down('KeyW'); await page.keyboard.press('ShiftLeft'); await sleep(300); await page.keyboard.up('KeyW');
  await log('after dash');
  // pause
  await page.keyboard.press('Escape'); await sleep(400); await shot('09-pause');
  await page.keyboard.press('Escape'); await sleep(300);
  await log('after resume');

  // collect shards by teleporting next to them (QA shortcut)
  for (let i = 0; i < 12; i++) {
    const left = await ev(() => { if (!G.shards.length || G.levelShards >= G.required) return -1; const s = G.shards[0]; G.player.x = s.x; G.player.y = s.y; G.player.safeX = s.x; G.player.safeY = s.y; G.player.inv = 5; return G.shards.length; });
    if (left < 0) break;
    await sleep(250);
  }
  await log('after shards');
  await sleep(500); await shot('10-rift-open');
  // move near rift & check it pulls in
  await ev(() => { const r = G.rift; G.player.x = r.x - 60; G.player.y = r.y; G.player.safeX = G.player.x; G.player.safeY = G.player.y; });
  await sleep(2800);
  await log('near rift');
  await shot('11-upgrade');
  const state = await ev(() => G.state);
  if (state === 'upgrade') { await page.keyboard.press('Digit1'); await sleep(800); }
  await log('depth2');
  await shot('12-depth2');
  // fps in game
  const fps2 = await ev(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  console.log('game fps', fps2);
  // let a lurker find us: teleport next to one
  await ev(() => { const l = G.enemies.find((e) => e.type === 'lurker'); G.player.x = l.x + 60; G.player.y = l.y; G.player.safeX = G.player.x; G.player.safeY = G.player.y; G.player.inv = 0; });
  await sleep(600); await shot('13-lurker');
  for (let i = 0; i < 40; i++) {
    const st = await ev(() => G.state);
    if (st === 'dead') break;
    await ev(() => { const l = G.enemies.find((e) => e.type === 'lurker'); if (G.player.inv <= 0 && !G.player.dead) G.damage(l); });
    await sleep(250);
  }
  await sleep(2600);
  await log('after death');
  await shot('14-dead');
  await page.keyboard.press('Enter'); await sleep(900);
  await log('after retry');
  await shot('15-retry');

  await page.keyboard.press('Escape'); await sleep(300);
  await page.click('#btn-pause-menu'); await sleep(900);
  await shot('16-menu-history');
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
