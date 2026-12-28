// Rock mass: bake time per depth, the texture has rock pixels, the rock only shows where lit,
// and screenshots of several depths after a ping.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const bake = await p.evaluate(() => {
    G.newRun(); const out = [];
    for (const d of [1, 4, 8, 12]) {
      const t = performance.now(); G.startDepth(d); const ms = performance.now() - t;
      const tx = Rock.tex, g = tx.getContext('2d'), id = g.getImageData(0, 0, tx.width, tx.height).data;
      let solid = 0; for (let i = 3; i < id.length; i += 16) if (id[i] > 200) solid++;
      out.push({ d, startDepthMs: +ms.toFixed(1), w: tx.width, h: tx.height, solidFrac: +(solid / (id.length / 16)).toFixed(2) });
    }
    return out;
  });
  console.log('bake', JSON.stringify(bake));
  // dark before any ping (nothing revealed): the rock layer adds ~nothing
  const lit = await p.evaluate(() => {
    G.startDepth(3); G.player.inv = 999;
    G.level.reveal.fill(0); G.level.mem.fill(0); G.render();
    const v = Rock.view, id = v.getContext('2d').getImageData(0, 0, v.width, v.height).data;
    let dark = 0; for (let i = 3; i < id.length; i += 4) dark += id[i]; dark /= id.length / 4;
    G.level.reveal.fill(1); G.render();
    const id2 = Rock.view.getContext('2d').getImageData(0, 0, v.width, v.height).data;
    let full = 0; for (let i = 3; i < id2.length; i += 4) full += id2[i]; full /= id2.length / 4;
    G.level.reveal.fill(0);
    return { unlitAlpha: +dark.toFixed(2), litAlpha: +full.toFixed(2) };
  });
  console.log('mask', JSON.stringify(lit));
  for (const d of [1, 3, 6, 8]) {
    await p.evaluate((d) => { G.startDepth(d); G.player.inv = 999; UI.show(null); }, d);
    await p.waitForTimeout(300);
    await p.evaluate(() => { G.player.chargeT = 1; G.firePing(1); });
    await p.waitForTimeout(900);
    await p.screenshot({ path: path.join(__dirname, `shots/130-rock-d${d}.png`) });
  }
  // coloured light: a flare parked against a wall tints the rock warm; same spot without it is not
  // (three fixed caves, with the flare the only lamp, so the answer doesn't depend on a lucky level)
  const one = (seed) => p.evaluate((seed) => {
    const was = G.run.daily; G.run.daily = seed; G.startDepth(2); G.run.daily = was; G.player.inv = 999; UI.show('hud'); G.crystals = []; G.enemies = []; G.pings = [];
    const lv = G.level, pl = G.player;
    // find the nearest wall straight out from the player, put a flare 30 px off it
    let best = null;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, d = lv.surfaceDist(pl.x, pl.y, Math.cos(a), Math.sin(a), 400); if (d < 380 && (!best || d < best.d)) best = { a, d }; }
    const fx = pl.x + Math.cos(best.a) * (best.d - 30), fy = pl.y + Math.sin(best.a) * (best.d - 30);
    const wx = pl.x + Math.cos(best.a) * (best.d + 10), wy = pl.y + Math.sin(best.a) * (best.d + 10); // just inside the rock
    lv.reveal.fill(0); lv.mem.fill(0);
    const sample = () => { G.render(); const v = Rock.view, z = G.zoom * G.zoomMul, q = v.width / G.w;
      const sx = ((wx - G.cam.x) * z + G.w / 2) * q, sy = ((wy - G.cam.y) * z + G.h / 2) * q;
      const d = v.getContext('2d').getImageData(Math.round(sx) - 2, Math.round(sy) - 2, 5, 5).data;
      let r = 0, gg = 0, b = 0, a = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; a += d[i + 3]; } return { r, g: gg, b, a }; };
    const gr = G.run.stats.glowR; G.run.stats.glowR = 1; // the creature's own glow would light the 'off' sample too
    G.flares = []; lv.reveal.fill(0.6); const off = sample(); lv.reveal.fill(0); // same stone, lit by sonar alone
    G.flares.push(new Flare(fx, fy, 0, 0)); G.flares[0].life = 8;
    const on = sample();
    G.flares = []; G.run.stats.glowR = gr;
    return { off, on, warm: on.a > 400 && on.r / on.b > (off.r / off.b) * 1.4 };
  }, seed);
  const caves = []; for (const s of ['rock-a', 'rock-b', 'rock-c']) caves.push(await one(s));
  const light = { warm: caves.every((c) => c.warm), caves };
  console.log('light', JSON.stringify(light));
  await p.evaluate(() => { const lv = G.level, pl = G.player; G.flares.push(new Flare(pl.x + 60, pl.y, 0, 0)); if (G.crystals[0]) { pl.x = G.crystals[0].x + 60; pl.y = G.crystals[0].y; G.crystals[0].ring = 1; } });
  await p.waitForTimeout(700);
  await p.screenshot({ path: path.join(__dirname, 'shots/131-rock-lights.png') });
  await p.evaluate(() => { G.rift.open = true; G.player.x = G.rift.x - 230; G.player.y = G.rift.y; G.cam.x = G.player.x; G.cam.y = G.player.y; });
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(__dirname, 'shots/132-rock-rift.png') });
  const pass = light.warm && bake.every((x) => x.startDepthMs < 400 && x.solidFrac > 0.2 && x.solidFrac < 0.95) && lit.unlitAlpha < 1 && lit.litAlpha > 20 /* mean over the view; varies 39–65 with how much rock a random level puts on screen */ && !errs.length;
  console.log('ERRORS', errs.length ? errs : 'none');
  console.log('ALL PASS:', pass);
  await b.close();
})();
