// Fuzz test: random input across all states. Checks for errors and invariant violations.
// Usage: node fuzz.js [seconds]
const { chromium } = require('playwright');
const path = require('path');
const SECONDS = +process.argv[2] || 120;
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message + '\n' + e.stack));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(600);
  // in-page invariant checker, every frame
  await p.evaluate(() => {
    window.__viol = [];
    const chk = () => {
      try {
        const pl = G.player;
        if (pl && (isNaN(pl.x) || isNaN(pl.y) || isNaN(pl.vx))) window.__viol.push('NaN player @' + G.state);
        if (pl && G.level && G.state === 'play' && !pl.dead && G.level.solidWorld(pl.x, pl.y)) window.__viol.push('player in rock');
        if (pl && pl.hp < 0) window.__viol.push('hp<0');
        for (const e of G.enemies) if (isNaN(e.x) || isNaN(e.y)) { window.__viol.push('NaN enemy ' + e.type); break; }
        const vis = UI.screens.filter((s) => document.getElementById(s).classList.contains('active'));
        if (vis.length > 1) window.__viol.push('multiple screens ' + vis.join(','));
        if (G.state === 'play' && vis.length) window.__viol.push('screen open during play: ' + vis.join(','));
      } catch (e) { window.__viol.push('checker ' + e.message); }
      requestAnimationFrame(chk);
    };
    requestAnimationFrame(chk);
  });
  const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyF', 'Enter', 'Digit1', 'Digit2', 'Digit3', 'KeyR', 'ArrowUp', 'ArrowLeft'];
  const states = {};
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < SECONDS * 1000) {
    i++;
    const r = Math.random();
    const st = await p.evaluate(() => G.state);
    states[st] = (states[st] || 0) + 1;
    if (r < 0.03) { await p.keyboard.press(Math.random() < 0.5 ? 'Escape' : 'KeyP'); }
    else if (r < 0.45) {
      const k = keys[Math.floor(Math.random() * keys.length)];
      await p.keyboard.down(k);
      await p.waitForTimeout(20 + Math.random() * 400);
      await p.keyboard.up(k);
    } else if (r < 0.55) {
      await p.mouse.click(Math.random() * 1100, Math.random() * 700, { button: Math.random() < 0.7 ? 'left' : 'right' });
    } else if (r < 0.68) {
      const btns = await p.$$('button');
      const vis = [];
      for (const bt of btns) if (await bt.isVisible()) vis.push(bt);
      if (vis.length) await vis[Math.floor(Math.random() * vis.length)].click({ force: true, timeout: 2000 }).catch(() => {});
    } else if (r < 0.9) {
      // speed things along: grab shards, jump into the open rift, or take a hit
      await p.evaluate(() => {
        if (G.state !== 'play' || !G.player || G.player.dead) return;
        const q = Math.random();
        if (q < 0.08 && G.run.depth < 7) { G.startDepth(7); return; }
        if (q < 0.4) { for (const s of G.shards.slice(0, 3)) { G.player.x = s.x; G.player.y = s.y; G.player.safeX = s.x; G.player.safeY = s.y; } }
        else if (q < 0.7 && G.rift.open) { G.player.x = G.rift.x; G.player.y = G.rift.y; }
        else if (G.enemies[0]) G.damage(G.enemies[0]);
      });
    } else if (r < 0.91) {
      await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    } else {
      await p.waitForTimeout(300);
    }
  }
  const viol = await p.evaluate(() => [...new Set(window.__viol)].slice(0, 20));
  const vcount = await p.evaluate(() => window.__viol.length);
  console.log('actions', i, 'states seen', JSON.stringify(states));
  console.log('depth now', await p.evaluate(() => G.run && G.run.depth), 'best', JSON.stringify(await p.evaluate(() => G.best)));
  console.log('violations', vcount, viol);
  console.log('ERRORS', errs.length ? errs.slice(0, 5).join('\n---\n') : 'none');
  await b.close();
})();
