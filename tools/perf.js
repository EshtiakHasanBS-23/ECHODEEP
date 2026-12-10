// Resolution / Retina performance sweep: render cost per frame during heavy pinging.
const { chromium } = require('playwright');
const path = require('path');
const sizes = [[800, 600, 2], [1440, 900, 2], [1920, 1080, 2], [2560, 1440, 2]];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [w, h, dpr] of sizes) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
    const r = await p.evaluate(() => {
      G.newRun(); G.startDepth(6); G.player.inv = 999;
      const ts = [], fx = [];
      for (let i = 0; i < 240; i++) {
        if (i % 40 === 0) G.firePing(1);
        if (i % 90 === 0) G.flares.push(new Flare(G.player.x, G.player.y, 200, 0));
        const a = performance.now(); G.update(1 / 60); G.render(); const m = performance.now(); Post.render(G, 1 / 60); if (Post.on) Post.gl.finish(); ts.push(m - a); fx.push(performance.now() - m);
      }
      ts.sort((x, y) => x - y); fx.sort((x, y) => x - y);
      return { avg: (ts.reduce((s, x) => s + x, 0) / ts.length).toFixed(2), p95: ts[Math.floor(ts.length * 0.95)].toFixed(2), max: ts[ts.length - 1].toFixed(2), postOn: Post.on, postAvg: (fx.reduce((s, x) => s + x, 0) / fx.length).toFixed(2), postP95: fx[Math.floor(fx.length * 0.95)].toFixed(2), segs: G.level.segs.length / 4, parts: G.fx.list.length };
    });
    await p.screenshot({ path: path.join(__dirname, `shots/perf-${w}x${h}.png`) });
    console.log(`${w}x${h}@${dpr}`, JSON.stringify(r), errs.length ? errs : '');
    await p.close();
  }
  await b.close();
})();
