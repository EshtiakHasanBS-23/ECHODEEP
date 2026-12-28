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

  // tileable 512² stone surface, built once: fractured facets (two scales of cells), each tilted
  // its own way and lit from the upper left, with dark seams between them. Stored as black or
  // white with alpha, so one 'source-atop' fill darkens and lightens whatever stone is below.
  makeDetail() {
    const N = 512, h = new Float32Array(N * N), NZ = this.noise, r = mulberry32(90210);
    // the 256² noise stretched over 512², averaged between texels so it has no steps
    const at = (x, y) => NZ[(y & 255) * 256 + (x & 255)];
    const soft = (x, y) => { const i = x >> 1, j = y >> 1, a = i + (x & 1), b = j + (y & 1); return (at(i, j) + at(a, j) + at(i, b) + at(a, b)) / 4; };
    for (const [cells, amp, seam] of [[9, 1, 0.055], [26, 0.42, 0.09]]) {
      const cs = N / cells, P = Array.from({ length: cells * cells }, () => [r(), r(), r() * 2 - 1, r() * 2 - 1, r()]);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        // warp the lookup so the seams wander instead of running dead straight
        const w = soft(x, y) - 0.5, w2 = soft(x + 82, y + 194) - 0.5;
        const u = x / cs + w * 0.9, v = y / cs + w2 * 0.9, ci = Math.floor(u), cj = Math.floor(v);
        let d1 = 9, d2 = 9, c1 = null, ox = 0, oy = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const p = P[((cj + dj + cells) % cells) * cells + ((ci + di + cells) % cells)], ex = u - ci - di - p[0], ey = (v - cj - dj - p[1]) * 1.35, d = ex * ex + ey * ey;
          if (d < d1) { d2 = d1; d1 = d; c1 = p; ox = ex; oy = ey; } else if (d < d2) d2 = d;
        }
        const edge = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / seam);
        h[y * N + x] += amp * ((c1[2] * ox + c1[3] * oy) * 0.5 + c1[4] * 0.35 - (1 - edge) * 0.42);
      }
    }
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, dx = h[y * N + ((x + 2) & 511)] - h[y * N + ((x - 2) & 511)], dy = h[((y + 2) & 511) * N + x] - h[((y - 2) & 511) * N + x];
      const grit = (NZ[((y * 3) & 255) * 256 + ((x * 3) & 255)] - 0.5) * 0.35;
      const l = clamp(-(dx + dy * 1.2) * 1.1 + (h[k] - 0.15) * 0.45 + grit, -1, 1);
      d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = l > 0 ? 235 : 0;
      d[k * 4 + 3] = l > 0 ? l * 78 : -l * 230;
    }
    g.putImageData(img, 0, 0);
    this.detail = c;
  },

  build(lv, wallRGB, seed = 0) {
    if (!this.noise) this.makeNoise();
    if (!this.detail) this.makeDetail();
    const S = lv.S, W = lv.W, H = lv.H, f = lv.ff, FW = lv.FW, SC = this.SC, NZ = this.noise;
    const cw = Math.ceil((W - 1) * S * SC), ch = Math.ceil((H - 1) * S * SC);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    const img = g.createImageData(cw, ch), d = img.data;
    const [wr, wg, wb] = wallRGB.split(',').map(Number);
    const inv = SUB / (S * SC);
    const RIM = this.RIM || (this.RIM = Float32Array.from({ length: 256 }, (_, i) => Math.exp(-(i / 255) * 5.5)));
    const seedX = (seed >>> 0) % 977, seedY = ((seed >>> 10) >>> 0) % 911;
    for (let y = 0; y < ch; y++) {
      const v = y * inv, j = Math.floor(v), fy = v - j;
      const wy = y / SC;
      for (let x = 0; x < cw; x++) {
        const u = x * inv, i = Math.floor(u), fx = u - i, k = j * FW + i;
        const top = f[k] + (f[k + 1] - f[k]) * fx, bot = f[k + FW] + (f[k + FW + 1] - f[k + FW]) * fx;
        const val = top + (bot - top) * fy;
        if (val < 0.47) continue;
        const wx = x / SC;
        // broad mottling, smoothly interpolated (fine detail comes from the detail tile at draw time)
        const nx = wx * 0.35 + seedX, ny = wy * 0.35 + seedY, a0 = nx | 0, b0 = ny | 0, u0 = nx - a0, v0 = ny - b0;
        const r0 = (b0 & 255) * 256, r1 = ((b0 + 1) & 255) * 256, c0 = a0 & 255, c1 = (a0 + 1) & 255;
        const n1 = (NZ[r0 + c0] * (1 - u0) + NZ[r0 + c1] * u0) * (1 - v0) + (NZ[r1 + c0] * (1 - u0) + NZ[r1 + c1] * u0) * v0;
        const t = Math.min(1, (val - 0.5) * 2.2); // 0 at the contour → 1 deep in rock
        const rim = t <= 0 ? 1 : RIM[(t * 255) | 0];
        const sv = 0.5 + 0.5 * Math.sin(wy * 0.05 + wx * 0.008 + n1 * 11), strata = sv * sv * sv;
        const lum = (0.2 + 0.26 * strata + 0.6 * n1 * n1) * (1 - 0.45 * t) + 0.85 * rim * (0.5 + 0.8 * n1);
        const o = (y * cw + x) * 4;
        // stone is mostly dark slate, warmed by the depth's own light near the edge
        const mix = 0.62 + 0.33 * rim;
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
    // Pools of light are gathered in a small buffer. Scaled back up it is naturally soft, so light
    // sinks into the stone and fades instead of ending in a straight cut.
    const D = 1 / Math.max(1, 9 * s), sw = Math.max(2, Math.ceil(vw * D)), sh = Math.max(2, Math.ceil(vh * D)), P = [s * D, 0, 0, s * D, (vw / 2 - cx * s) * D, (vh / 2 - cy * s) * D];
    const pools = (name, paint) => {
      const c = this[name] || (this[name] = document.createElement('canvas')), p = c.getContext('2d');
      if (c.width !== sw || c.height !== sh) { c.width = sw; c.height = sh; }
      p.setTransform(1, 0, 0, 1, 0, 0); p.globalCompositeOperation = 'source-over'; p.globalAlpha = 1; p.clearRect(0, 0, sw, sh);
      p.setTransform(...P); p.globalCompositeOperation = 'lighter';
      for (const L of lights) { p.save(); G.clipToLight(p, L.x, L.y, L.r, 48, 24); paint(p, L); p.restore(); }
      return c;
    };
    if (lights.length) {
      const c = pools('maskPool', (p, L) => { p.globalAlpha = Math.min(1, L.a); p.drawImage(this.lightSprite('255,255,255'), L.x - L.r, L.y - L.r, L.r * 2, L.r * 2); });
      lg.setTransform(1, 0, 0, 1, 0, 0); lg.drawImage(c, 0, 0, sw / D, sh / D);
    }
    lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-over';
    // 2. rock texture, kept only where visible
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, vw, vh);
    g.setTransform(...T);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.tex, 0, 0, this.tex.width / this.SC, this.tex.height / this.SC);
    // stone surface detail, world-anchored, painted only onto the rock
    if (!this.pat) this.pat = g.createPattern(this.detail, 'repeat');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = this.pat;
    g.fillRect(cx - vw / 2 / s, cy - vh / 2 / s, vw / s, vh / s);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(lb, 0, 0);
    // 3. light the stone additively with each light's colour: pools in cb, cut to the rock's shape, added
    if (lights.length) {
      const cb = (this.cbuf = this.cbuf || document.createElement('canvas')), cg = (this.cg = this.cg || cb.getContext('2d'));
      if (cb.width !== vw || cb.height !== vh) { cb.width = vw; cb.height = vh; }
      cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, vw, vh);
      const c = pools('colorPool', (p, L) => { p.globalAlpha = Math.min(1, L.a * 0.8); p.drawImage(this.lightSprite(L.rgb), L.x - L.r, L.y - L.r, L.r * 2, L.r * 2); });
      cg.imageSmoothingEnabled = true; cg.drawImage(c, 0, 0, sw / D, sh / D);
      cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalAlpha = 1;
      cg.globalCompositeOperation = 'destination-in'; cg.drawImage(v, 0, 0);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.drawImage(cb, 0, 0);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    ctx.drawImage(v, 0, 0, G.w, G.h);
  },
};
