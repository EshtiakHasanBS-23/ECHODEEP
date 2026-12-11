// Creature close-ups: poses each hunter in its key states next to the player at high zoom
// and screenshots them (shots/160-*.png). Usage: node creatures.js [type ...]
const { chromium } = require('playwright');
const path = require('path');
const want = process.argv.slice(2);
const POSES = [
  ['lurker-idle', 'lurker', (e) => { e.state = 'patrol'; e.atk = null; e.jaw = 0; }],
  ['lurker-hunt', 'lurker', (e) => { e.state = 'hunt'; e.atk = null; e.jaw = 0.2; e.alert = 1; }],
  ['lurker-wind', 'lurker', (e) => { e.state = 'hunt'; e.atk = 'wind'; e.atkT = 0.15; e.jaw = 1; e.alert = 1; }],
  ['lurker-stun', 'lurker', (e) => { e.stun = 2; e.state = 'search'; e.jaw = 0.3; }],
  ['warden', 'warden', (e) => { e.state = 'roam'; e.facing = Math.PI; e.body.forEach((b, i) => { b.x = e.x + i * 16; b.y = e.y + Math.sin(i * 0.35 + e.t * 2) * 14; }); }],
  ['eel', 'eel', (e) => { e.state = 'patrol'; e.body.forEach((b, i) => { b.x = e.x + 4 + i * 7; b.y = e.y + Math.sin(i * 0.6 + e.t * 3) * 9; }); }],
  ['eel-coil', 'eel', (e) => { e.state = 'coil'; e.body.forEach((b, i) => { b.x = e.x + 4 + i * 6; b.y = e.y + Math.sin(i * 0.9) * 12; }); }], ['shade', 'shade', () => {}], ['drifter', 'drifter', () => {}],
];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  for (const [name, type, pose] of POSES) {
    if (want.length && !want.some((w) => name.startsWith(w))) continue;
    const found = await p.evaluate(({ type, pose }) => {
      G.newRun(); G.startDepth(type === 'warden' ? 8 : type === 'shade' ? 5 : type === 'eel' ? 3 : 2); UI.show('hud'); G.hintQueue = []; G.settings.hints = false;
      const pl = G.player; pl.inv = 999;
      const e = G.enemies.find((x) => x.type === type);
      if (!e) return false;
      for (const o of G.enemies) if (o !== e) o.x += 20000;
      e.x = pl.x + (type === 'warden' ? 90 : 70); e.y = pl.y - 10; e.facing = Math.PI; e.reveal = 1; e.stun = 0;
      (0, eval)('(' + pose + ')')(e);
      G.level.reveal.fill(0.6);
      window.__pose = () => { e.reveal = 1; e.x = pl.x + (type === 'warden' ? 90 : 70); e.y = pl.y - 10; e.facing = Math.PI; e.vx = e.vy = 0; (0, eval)('(' + pose + ')')(e); };
      G.zoom = type === 'warden' ? 2.0 : 2.6;
      return true;
    }, { type, pose: pose.toString() });
    if (!found) { console.log(name, 'not present'); continue; }
    for (let i = 0; i < 20; i++) { await p.evaluate(() => window.__pose()); await p.waitForTimeout(30); }
    await p.screenshot({ path: path.join(__dirname, `shots/160-${name}.png`), clip: { x: 300, y: 130, width: 600, height: 340 } });
    console.log('shot', name);
  }
  console.log('ERRORS', errs.length ? errs : 'none');
  await b.close();
})();
