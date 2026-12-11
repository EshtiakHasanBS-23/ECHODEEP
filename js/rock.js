'use strict';
// ── Rock mass ──────────────────────────────────────────────────────────
// The walls used to be bare contour lines. Rock bakes a textured stone image once
// per level from the density field (rim-lit at the cave edge, mottled, with strata
// and hairline cracks, tinted to the depth), then each frame shows it only where
// sound has lit it: the reveal/memory grid, upscaled with smoothing, is the mask.
const Rock = {
  SC: 0.36, // baked texels per world px (the stone is soft; this keeps the first-frame upload small)
  noise: null,

  // tileable 256² value-noise (3 octaves), built once
  makeNoise() {
    const N = 256, out = new Float32Array(N * N);
    const lattice = (g) => { const r = mulberry32(g * 7919); const a = new Float32Array(g * g); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
    const oct = [[8, 0.55], [32, 0.3], [64, 0.15]];
    for (const [g, w] of oct) {
      const L = lattice(g), c = N / g;
      for (let y = 0; y < N; y++) {
        const v = y / c, j = Math.floor(v), fy = v - j, sy = fy * fy * (3 - 2 * fy), j1 = (j + 1) % g;
        for (let x = 0; x < N; x++) {
          const u = x / c, i = Math.floor(u), fx = u - i, sx = fx * fx * (3 - 2 * fx), i1 = (i + 1) % g;
          const a = L[j * g + i] + (L[j * g + i1] - L[j * g + i]) * sx;
          const b = L[j1 * g + i] + (L[j1 * g + i1] - L[j1 * g + i]) * sx;
          out[y * N + x] += (a + (b - a) * sy) * w;
        }
      }
    }
    this.noise = out;
  },

  build(lv, wallRGB, seed = 0) {
    if (!this.noise) this.makeNoise();
    const S = lv.S, W = lv.W, H = lv.H, f = lv.f, SC = this.SC, NZ = this.noise;
    const cw = Math.ceil((W - 1) * S * SC), ch = Math.ceil((H - 1) * S * SC);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    const img = g.createImageData(cw, ch), d = img.data;
    const [wr, wg, wb] = wallRGB.split(',').map(Number);
    const inv = 1 / (S * SC);
    const RIM = this.RIM || (this.RIM = Float32Array.from({ length: 256 }, (_, i) => Math.exp(-(i / 255) * 5.5)));
    const seedX = (seed >>> 0) % 977, seedY = ((seed >>> 10) >>> 0) % 911;
    for (let y = 0; y < ch; y++) {
      const v = y * inv, j = Math.floor(v), fy = v - j;
      const wy = y / SC;
      for (let x = 0; x < cw; x++) {
        const u = x * inv, i = Math.floor(u), fx = u - i, k = j * W + i;
        const top = f[k] + (f[k + 1] - f[k]) * fx, bot = f[k + W] + (f[k + W + 1] - f[k + W]) * fx;
        const val = top + (bot - top) * fy;
        if (val < 0.47) continue;
        const wx = x / SC;
        // noise lookups at two scales (tileable 256 grid; world-anchored, seeded per level)
        const n1 = NZ[((((wy * 0.35) | 0) + seedY) & 255) * 256 + ((((wx * 0.35) | 0) + seedX) & 255)];
        const n2 = NZ[((((wy * 1.6) | 0) + seedX) & 255) * 256 + ((((wx * 1.6) | 0) + seedY) & 255)];
        const t = Math.min(1, (val - 0.5) * 2.2); // 0 at the contour → 1 deep in rock
        const rim = t <= 0 ? 1 : RIM[(t * 255) | 0];
        const sv = 0.5 + 0.5 * Math.sin(wy * 0.05 + wx * 0.008 + n1 * 11), strata = sv * sv * sv;
        const crack = Math.abs(n1 - 0.5) < 0.014 ? 0.35 : 1;
        const lum = ((0.12 + 0.20 * strata + 0.42 * n2 * n2) * (1 - 0.55 * t) + 0.85 * rim * (0.6 + 0.6 * n2)) * crack;
        const o = (y * cw + x) * 4;
        // stone is mostly dark slate, warmed by the depth's own light near the edge
        const mix = 0.45 + 0.5 * rim;
        d[o] = Math.min(255, lum * (60 * (1 - mix) + wr * mix));
        d[o + 1] = Math.min(255, lum * (70 * (1 - mix) + wg * mix));
        d[o + 2] = Math.min(255, lum * (90 * (1 - mix) + wb * mix));
        d[o + 3] = Math.round(255 * Math.min(1, (val - 0.47) / 0.06)); // ~1 texel AA edge
      }
    }
    g.putImageData(img, 0, 0);
    const mask = document.createElement('canvas'); mask.width = W; mask.height = H;
    const mg = mask.getContext('2d');
    this.lv = lv; this.tex = c; this.mask = mask;
    // Hand the big texture to the GPU once as an ImageBitmap. Drawn from a putImageData canvas,
    // Chrome would later convert it to an accelerated canvas mid-play: a one-off ~150-190 ms hitch.
    if (typeof createImageBitmap === 'function') createImageBitmap(c).then((bm) => { if (this.lv === lv) this.tex = bm; }).catch(() => {}); this.mg = mg; this.mimg = mg.createImageData(W, H);
    this.view = this.view || document.createElement('canvas');
    this.vg = this.view.getContext('2d');
  },

  // soft (1-r)² light sprite: smoother than Glow's peaky core, right for lighting a surface
  lightSprite(rgb) {
    const C = (this.sprites = this.sprites || {});
    if (C[rgb]) return C[rgb];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 8; i++) { const t = i / 8; gr.addColorStop(t, `rgba(${rgb},${((1 - t) * (1 - t)).toFixed(3)})`); }
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return (C[rgb] = c);
  },

  // draw the lit rock into ctx (screen space). cx,cy: camera centre, z: zoom, lights: [{x,y,r,rgb,a}]
  draw(ctx, G, cx, cy, z, lights = []) {
    const lv = G.level;
    if (!lv || this.lv !== lv || !this.tex) return;
    const R = lv.reveal, M = lv.mem, md = this.mimg.data;
    const memK = G.settings.contrast ? 0.45 : 0.22, lantern = G.has('glowsea') ? 0.35 : 0;
    for (let k = 0, n = R.length; k < n; k++) {
      const a = Math.max(R[k] * 1.15, M[k] * memK, lantern);
      md[k * 4 + 3] = a >= 1 ? 255 : (a * 255) | 0;
    }
    this.mg.putImageData(this.mimg, 0, 0);
    // offscreen at half the canvas resolution (the rock is soft; walls stay crisp on top)
    // half the canvas resolution, capped: the rock is soft, the crisp walls are drawn on top
    const dpr = G.dpr, q = Math.min(0.5, 1400 / (G.w * dpr)), vw = Math.ceil(G.w * dpr * q), vh = Math.ceil(G.h * dpr * q);
    const v = this.view, g = this.vg;
    const lb = (this.lbuf = this.lbuf || document.createElement('canvas')), lg = (this.lg = this.lg || lb.getContext('2d'));
    if (v.width !== vw || v.height !== vh) { v.width = vw; v.height = vh; }
    if (lb.width !== vw || lb.height !== vh) { lb.width = vw; lb.height = vh; }
    const s = dpr * q * z, T = [s, 0, 0, s, vw / 2 - cx * s, vh / 2 - cy * s];
    // 1. visibility mask = sonar reveal/memory grid + occluded light pools
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, vw, vh);
    lg.setTransform(...T); lg.imageSmoothingEnabled = true;
    lg.drawImage(this.mask, -lv.S / 2, -lv.S / 2, lv.W * lv.S, lv.H * lv.S);
    lg.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      lg.save(); G.clipToLight(lg, L.x, L.y, L.r, 40, 26);
      lg.globalAlpha = Math.min(1, L.a); lg.drawImage(this.lightSprite('255,255,255'), L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
      lg.restore();
    }
    lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-over';
    // 2. rock texture, kept only where visible
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, vw, vh);
    g.setTransform(...T);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.tex, 0, 0, this.tex.width / this.SC, this.tex.height / this.SC);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(lb, 0, 0);
    // 3. light the stone additively with each light's colour: pools in cb, cut to the rock's shape, added
    if (lights.length) {
      const cb = (this.cbuf = this.cbuf || document.createElement('canvas')), cg = (this.cg = this.cg || cb.getContext('2d'));
      if (cb.width !== vw || cb.height !== vh) { cb.width = vw; cb.height = vh; }
      cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, vw, vh);
      cg.setTransform(...T); cg.globalCompositeOperation = 'lighter';
      for (const L of lights) {
        cg.save(); G.clipToLight(cg, L.x, L.y, L.r, 40, 26);
        cg.globalAlpha = Math.min(1, L.a * 0.8); cg.drawImage(this.lightSprite(L.rgb), L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
        cg.restore();
      }
      cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalAlpha = 1;
      cg.globalCompositeOperation = 'destination-in'; cg.drawImage(v, 0, 0);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.drawImage(cb, 0, 0);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    ctx.drawImage(v, 0, 0, G.w, G.h);
  },
};
