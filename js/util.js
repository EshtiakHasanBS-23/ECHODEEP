'use strict';
// ── Shared math / helpers ────────────────────────────────────────────────
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ── Pre-rendered glow sprites (much cheaper than shadowBlur) ─────────────
const Glow = {
  cache: {},
  get(rgb) {
    let c = this.cache[rgb];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.18, `rgba(${rgb},0.55)`);
    gr.addColorStop(0.45, `rgba(${rgb},0.16)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    this.cache[rgb] = c;
    return c;
  },
  // draw additive glow of radius r at x,y
  draw(ctx, rgb, x, y, r, a = 1) {
    if (a <= 0.003) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(this.get(rgb), x - r, y - r, r * 2, r * 2);
  },
};

// ── Persistent storage (never throws) ────────────────────────────────────
const Store = {
  get(k, def) {
    try { const v = localStorage.getItem('echodeep.' + k); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  },
  set(k, v) {
    try { localStorage.setItem('echodeep.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ }
  },
};

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// predator speed multiplier for the chosen difficulty (Gentle = 15% slower)
function predMul() { return typeof G !== 'undefined' && G.run && G.run.gentle ? 0.85 : 1; }
