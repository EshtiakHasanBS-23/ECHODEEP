'use strict';
// ── Distant biome backdrop ───────────────────────────────────────────────
// Each depth gets its own far-off silhouettes (kelp, ribcages, vaults, teeth,
// cathedral arches…), pre-rendered once into a seamless tile and drawn with
// slow parallax behind the cave. They sit just above the background colour,
// and a sonar ping briefly lights them up, as if the echo comes back from far
// away.
const Backdrop = {
  TW: 1400, TH: 1000,
  MOTIFS: ['shelf', 'kelp', 'arches', 'ribs', 'vaults', 'teeth', 'cathedral', 'heart'],

  motifFor(d) {
    if (d <= this.MOTIFS.length) return this.MOTIFS[d - 1];
    return this.MOTIFS[1 + ((d * 5) % (this.MOTIFS.length - 1))]; // endless: reuse the deeper biomes
  },

  build(d, rgb, seed) {
    // painted at half resolution and blurred: far things should look soft and out
    // of focus, never like the crisp, interactive cave walls in front of them
    const c = document.createElement('canvas');
    c.width = this.TW / 2; c.height = this.TH / 2;
    const g = c.getContext('2d');
    g.scale(0.5, 0.5);
    const r = mulberry32(seed | 0);
    const motif = this.motifFor(d);
    g.fillStyle = `rgba(${rgb},0.05)`;
    g.strokeStyle = `rgba(${rgb},0.06)`;
    g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
    this.rgb = rgb;
    this[motif](g, r);
    const out = document.createElement('canvas');
    out.width = c.width; out.height = c.height;
    const o = out.getContext('2d');
    o.filter = 'blur(2px)'; // ignored where unsupported; the half-res upscale still softens
    o.drawImage(c, 0, 0);
    return { canvas: out, motif, rgb };
  },

  // Draw `fn` 9 times (offset by ±tile) so shapes crossing an edge wrap seamlessly.
  wrap(g, fn) {
    for (const dx of [-this.TW, 0, this.TW]) for (const dy of [-this.TH, 0, this.TH]) {
      g.save(); g.translate(dx, dy); fn(); g.restore();
    }
  },
  both(g) { g.fill(); g.stroke(); },

  // 1 · ragged shelf rock on the horizon
  shelf(g, r) {
    const { TW, TH } = this;
    for (let k = 0; k < 3; k++) {
      const y0 = TH * (0.3 + k * 0.28), amp = 40 + r() * 60;
      const pts = [];
      for (let x = 0; x <= TW; x += 40) pts.push([x, y0 + Math.sin(x * 0.006 + k * 2) * amp * 0.5 + (r() - 0.5) * amp]);
      pts[pts.length - 1][1] = pts[0][1];
      const fade = g.createLinearGradient(0, y0 - amp, 0, y0 + 240); // ridge fades into haze, no hard bottom edge
      fade.addColorStop(0, `rgba(${this.rgb},0.06)`); fade.addColorStop(1, `rgba(${this.rgb},0)`);
      this.wrap(g, () => {
        g.beginPath(); g.moveTo(0, y0 + 240);
        for (const [x, y] of pts) g.lineTo(x, y);
        g.lineTo(TW, y0 + 240); g.closePath();
        const fs = g.fillStyle; g.fillStyle = fade; g.fill(); g.fillStyle = fs;
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      });
    }
  },

  // 2 · towering kelp ribbons
  kelp(g, r) {
    const { TW, TH } = this;
    for (let i = 0; i < 11; i++) {
      const x0 = r() * TW, h = TH * (0.45 + r() * 0.55), w = 5 + r() * 9, ph = r() * 6, amp = 20 + r() * 40;
      const y0 = r() * TH;
      this.wrap(g, () => {
        g.beginPath();
        for (let s = 0; s <= 24; s++) { const t = s / 24; g.lineTo(x0 + Math.sin(t * 5 + ph) * amp * t - w * (1 - t * 0.6), y0 - t * h); }
        for (let s = 24; s >= 0; s--) { const t = s / 24; g.lineTo(x0 + Math.sin(t * 5 + ph) * amp * t + w * (1 - t * 0.6), y0 - t * h); }
        g.closePath(); this.both(g);
        for (let s = 3; s < 24; s += 3) { // leaf blades
          const t = s / 24, lx = x0 + Math.sin(t * 5 + ph) * amp * t, ly = y0 - t * h, side = s % 6 ? 1 : -1;
          g.beginPath(); g.ellipse(lx + side * 14, ly, 16, 5, side * 0.6, 0, TAU); this.both(g);
        }
      });
    }
  },

  // 3 · eroded rock arches
  arches(g, r) {
    const { TW, TH } = this;
    for (let i = 0; i < 7; i++) {
      const x = r() * TW, y = r() * TH, R = 90 + r() * 140, t = 22 + r() * 26;
      this.wrap(g, () => {
        g.beginPath(); g.arc(x, y, R, Math.PI, 0); g.lineTo(x + R, y + R * 0.9); g.lineTo(x + R - t, y + R * 0.9);
        g.arc(x, y, R - t, 0, Math.PI, true); g.lineTo(x - R + t, y + R * 0.9); g.lineTo(x - R, y + R * 0.9); g.closePath();
        this.both(g);
      });
    }
  },

  // 4 · giant ribcages and spines
  ribs(g, r) {
    const { TW, TH } = this;
    for (let i = 0; i < 3; i++) {
      const x = r() * TW, y = r() * TH, len = 260 + r() * 260, ang = (r() - 0.5) * 0.8, n = 7 + Math.floor(r() * 5);
      this.wrap(g, () => {
        g.save(); g.translate(x, y); g.rotate(ang);
        g.lineWidth = 6; g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke(); g.lineWidth = 2;
        for (let k = 0; k < n; k++) {
          const px = -len / 2 + (k + 0.5) * (len / n), rl = (90 + 60 * Math.sin((k / n) * Math.PI)) * (0.8 + r() * 0.1);
          for (const sd of [-1, 1]) {
            g.beginPath(); g.moveTo(px, 0);
            g.bezierCurveTo(px + 30, sd * rl * 0.5, px + 10, sd * rl, px - 25, sd * rl * 1.05);
            g.lineWidth = 6; g.stroke(); g.lineWidth = 2;
          }
          g.beginPath(); g.arc(px, 0, 7, 0, TAU); this.both(g); // vertebra
        }
        g.restore();
      });
    }
  },

  // 5 · geometric pressure vaults: pillars, lintels, rivets
  vaults(g, r) {
    const { TW, TH } = this;
    for (let i = 0; i < 6; i++) {
      const x = r() * TW, y = r() * TH, w = 34 + r() * 40, h = 220 + r() * 300;
      this.wrap(g, () => {
        g.beginPath(); g.rect(x - w / 2, y - h / 2, w, h); this.both(g);
        g.beginPath(); g.rect(x - w * 0.8, y - h / 2 - 16, w * 1.6, 16); this.both(g);
        g.beginPath(); g.rect(x - w * 0.8, y + h / 2, w * 1.6, 16); this.both(g);
        for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(x - w / 2, y - h / 2 + (h * k) / 5); g.lineTo(x + w / 2, y - h / 2 + (h * k) / 5); g.stroke(); }
      });
    }
    for (let i = 0; i < 4; i++) { // long beams
      const y = r() * TH, x = r() * TW, L = 300 + r() * 400;
      this.wrap(g, () => { g.beginPath(); g.rect(x, y, L, 14); this.both(g); });
    }
  },

  // 6 · jaws of stalactite teeth
  teeth(g, r) {
    const { TW, TH } = this;
    for (let i = 0; i < 5; i++) {
      const y = r() * TH, x = r() * TW, span = 360 + r() * 360, gap = 120 + r() * 80, n = 6 + Math.floor(r() * 5);
      this.wrap(g, () => {
        for (const sd of [-1, 1]) {
          const base = y + sd * gap / 2;
          g.beginPath(); g.moveTo(x - span / 2, base + sd * 30);
          for (let k = 0; k < n; k++) {
            const a = x - span / 2 + (k * span) / n, b = a + span / n, tl = (40 + 50 * Math.sin(((k + 0.5) / n) * Math.PI)) * (0.7 + 0.3 * ((k * 7) % 3) / 2);
            g.lineTo(a, base); g.lineTo((a + b) / 2, base - sd * tl); g.lineTo(b, base);
          }
          g.lineTo(x + span / 2, base + sd * 30); g.closePath(); this.both(g);
        }
      });
    }
  },

  // 7 · cathedral: lancet arches, rose windows, spires
  cathedral(g, r) {
    const { TW, TH } = this;
    const lancet = (x, y, w, h) => {
      g.beginPath(); g.moveTo(x - w / 2, y + h / 2); g.lineTo(x - w / 2, y - h / 2 + w * 0.8);
      g.quadraticCurveTo(x - w / 2, y - h / 2, x, y - h / 2 - w * 0.4);
      g.quadraticCurveTo(x + w / 2, y - h / 2, x + w / 2, y - h / 2 + w * 0.8);
      g.lineTo(x + w / 2, y + h / 2); g.closePath(); this.both(g);
    };
    for (let i = 0; i < 3; i++) {
      const x = r() * TW, y = r() * TH, n = 3 + Math.floor(r() * 3), w = 46 + r() * 20;
      this.wrap(g, () => {
        for (let k = 0; k < n; k++) lancet(x + (k - (n - 1) / 2) * w * 1.5, y, w, 200 + (k === (n - 1) / 2 ? 80 : 0));
        g.beginPath(); g.arc(x, y - 200, w * 0.9, 0, TAU); this.both(g); // rose window
        for (let s = 0; s < 8; s++) { g.beginPath(); g.moveTo(x, y - 200); g.lineTo(x + Math.cos(s * TAU / 8) * w * 0.9, y - 200 + Math.sin(s * TAU / 8) * w * 0.9); g.stroke(); }
      });
    }
    for (let i = 0; i < 4; i++) {
      const x = r() * TW, y = r() * TH, h = 200 + r() * 200, w = 16 + r() * 18;
      this.wrap(g, () => { g.beginPath(); g.moveTo(x - w, y + h / 2); g.lineTo(x, y - h / 2); g.lineTo(x + w, y + h / 2); g.closePath(); this.both(g); });
    }
  },

  // 8 · the Hollow Heart: branching veins converging on dark chambers
  heart(g, r) {
    const { TW, TH } = this;
    const vein = (x, y, a, len, w, depth) => {
      if (depth <= 0 || len < 12) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo((x + x2) / 2 + (r() - 0.5) * len * 0.5, (y + y2) / 2 + (r() - 0.5) * len * 0.5, x2, y2); g.stroke();
      vein(x2, y2, a + (r() - 0.5) * 1.1, len * 0.72, w * 0.7, depth - 1);
      if (r() < 0.6) vein(x2, y2, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.6, w * 0.6, depth - 1);
    };
    for (let i = 0; i < 3; i++) {
      const x = r() * TW, y = r() * TH, R = 70 + r() * 50, rot = r() * 0.4;
      const seedv = (r() * 1e9) | 0;
      this.wrap(g, () => {
        g.beginPath(); g.ellipse(x, y, R, R * 1.2, rot, 0, TAU); this.both(g);
        const rr = r; r = mulberry32(seedv); // same branching in every wrapped copy
        for (let k = 0; k < 6; k++) vein(x, y, (k / 6) * TAU + 0.3, 120 + r() * 80, 9, 5);
        r = rr;
      });
    }
    g.lineWidth = 2;
  },

  // draw: tile with slow parallax, plus a fainter, smaller far layer
  draw(ctx, bd, camX, camY, w, h, flash, time) {
    if (!bd) return;
    const layers = [[0.1, 0.55, 0.4], [0.22, 1, 1]]; // [parallax, scale, alpha]
    const beat = bd.motif === 'heart' ? 0.75 + 0.25 * Math.pow(Math.max(0, Math.sin(time * 2.2)), 8) : 1;
    for (const [par, sc, al] of layers) {
      const tw = this.TW * sc, th = this.TH * sc;
      let ox = (-camX * par) % tw, oy = (-camY * par) % th;
      if (ox > 0) ox -= tw; if (oy > 0) oy -= th;
      ctx.globalAlpha = Math.min(1, al * (0.22 + flash * 0.6) * beat);
      for (let x = ox; x < w; x += tw) for (let y = oy; y < h; y += th) ctx.drawImage(bd.canvas, x, y, tw, th);
    }
    ctx.globalAlpha = 1;
  },
};
