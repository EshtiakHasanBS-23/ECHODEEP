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
  const pass = bake.every((x) => x.startDepthMs < 400 && x.solidFrac > 0.2 && x.solidFrac < 0.95) && lit.unlitAlpha < 1 && lit.litAlpha > 40 && !errs.length;
  console.log('ERRORS', errs.length ? errs : 'none');
  console.log('ALL PASS:', pass);
  await b.close();
})();
