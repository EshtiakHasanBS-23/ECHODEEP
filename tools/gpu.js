// Runs the game on the machine's REAL GPU (ANGLE/Metal on a Mac) instead of the software renderer
// the other tests get. Fails if the effect layer comes out black or switches itself off.
// Also reports real frame pacing. Usage: node gpu.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const mac = process.platform === 'darwin';
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: [...(mac ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (/post-fx/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  const renderer = await p.evaluate(() => { const g = Post.gl; const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'none'; });
  const software = /swiftshader|software|llvmpipe/i.test(renderer);
  await p.screenshot({ path: path.join(__dirname, 'shots/200-gpu-menu.png') });
  await p.click('#btn-play'); await p.waitForTimeout(3500);
  // real frame pacing while swimming and pinging with real keys
  await p.evaluate(() => { G.player.inv = 1e9; window.__ft = []; let l = performance.now(); const f = (n) => { __ft.push(n - l); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  for (let i = 0; i < 6; i++) { await p.keyboard.down('KeyD'); await p.keyboard.down('Space'); await p.waitForTimeout(500 + i * 100); await p.keyboard.up('Space'); await p.waitForTimeout(250); if (i === 3) await p.screenshot({ path: path.join(__dirname, 'shots/200-gpu-play.png') }); await p.keyboard.up('KeyD'); }
  const r = await p.evaluate(() => {
    const f = __ft.slice(5).sort((a, b) => a - b);
    // read back the composited frame in the same task it was drawn in
    G.render(); Post.render(G, 0.016);
    const gl = Post.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let lit = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 12) lit++;
    return { on: Post.on, verified: !!Post.verified, litPct: +(100 * lit / (w * h)).toFixed(1), frames: f.length, median: +f[f.length >> 1].toFixed(1), p99: +f[Math.floor(f.length * 0.99)].toFixed(1), max: +f[f.length - 1].toFixed(1) };
  });
  console.log('renderer', renderer, software ? '(SOFTWARE: not a real-GPU result)' : '(real GPU)');
  console.log(JSON.stringify(r));
  console.log('ALL PASS:', r.on && r.verified && r.litPct > 30 && !errs.length);
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
