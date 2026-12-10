// Game-feel: shard fly-to-HUD (counter lags then catches up), +100 popup, hit-stop on damage,
// stun popup, and the Rift-opening moment. Runs through the real rAF loop.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  await p.evaluate(() => { G.newRun(); G.startDepth(1); G.player.inv = 999; for (const e of G.enemies) { e.x += 5000; } UI.show('hud'); });
  await p.waitForTimeout(300);
  const r = {};
  // take one shard by moving it onto the player
  await p.evaluate(() => { const s = G.shards[0]; s.x = G.player.x + 40; s.y = G.player.y; G.player.x = s.x; G.player.y = s.y; });
  await p.waitForTimeout(260);
  r.mid = await p.evaluate(() => ({ lvl: G.levelShards, hud: document.querySelector('#hud-shards').textContent.trim(), gems: document.querySelectorAll('.fly-gem').length, popups: (G.popups || []).map((q) => q.text) }));
  await p.screenshot({ path: path.join(__dirname, 'shots/140-fly-gem.png') });
  await p.waitForTimeout(800);
  r.after = await p.evaluate(() => ({ hud: document.querySelector('#hud-shards').textContent.trim(), gems: document.querySelectorAll('.fly-gem').length, inFlight: UI.inFlight }));
  // hit-stop: take damage, the world freezes briefly while rendering continues
  r.hitstop = await p.evaluate(async () => {
    const pl = G.player; pl.inv = 0;
    const src = { type: 'drifter', x: pl.x - 30, y: pl.y };
    G.damage(src);
    const hs = G.hitStopT, t0 = pl.x;
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const frozen = Math.abs(pl.x - t0) < 0.01;
    await new Promise((res) => setTimeout(res, 250));
    return { hs: +hs.toFixed(3), frozenDuring: frozen, movedAfter: Math.abs(pl.x - t0) > 1 };
  });
  // stun popup
  r.stun = await p.evaluate(() => { const e = G.enemies.find((x) => x.type === 'lurker') || G.enemies[0]; e.x = G.player.x + 120; e.y = G.player.y; G.stunEnemy(e, G.player.x, G.player.y); return (G.popups || []).some((q) => q.text === 'STUNNED'); });
  await p.waitForTimeout(100);
  await p.screenshot({ path: path.join(__dirname, 'shots/141-stun-popup.png') });
  // rift opening: collect up to required
  await p.evaluate(() => { G.player.inv = 999; G.player.hp = 3; });
  r.rift = await p.evaluate(async () => {
    while (G.levelShards < G.required) {
      const s = G.shards.find((o) => !o.taken); if (!s) break;
      G.player.x = s.x; G.player.y = s.y; G.player.vx = G.player.vy = 0;
      await new Promise((res) => setTimeout(res, 120));
    }
    return { open: G.rift.open, ripples: (G.ripples || []).length, slow: G.slowT > 0 || G.slowmo < 0.9 };
  });
  await p.waitForTimeout(80);
  await p.screenshot({ path: path.join(__dirname, 'shots/142-rift-open.png') });
  console.log(JSON.stringify(r));
  const pass = r.mid.lvl === 1 && /^◆\s*0/.test(r.mid.hud) && r.mid.gems === 1 && r.mid.popups.includes('+100') &&
    /^◆\s*1/.test(r.after.hud) && r.after.gems === 0 && r.after.inFlight === 0 &&
    r.hitstop.hs > 0.05 && r.hitstop.frozenDuring && r.hitstop.movedAfter && r.stun && r.rift.open && !errs.length;
  console.log('ERRORS', errs.length ? errs : 'none');
  console.log('ALL PASS:', pass);
  await b.close();
})();
