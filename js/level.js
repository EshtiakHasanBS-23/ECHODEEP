'use strict';
// ── Procedural cave: cellular automata + guaranteed winding route ────────
// Grid points are "tiles" centered at (i*S, j*S). Wall outlines are built
// with marching squares so they look organic; collision uses those segments.
const TILE = 28;
const SUB = 4; // the wall contour is traced on a grid this many times finer than the tiles

class Level {
  constructor(depth, seed) {
    this.depth = depth;
    this.S = TILE;
    this.rng = mulberry32(seed);
    const d = Math.min(depth, 10);
    this.W = Math.floor(92 + d * 9);
    this.H = Math.floor(60 + d * 4);
    this.generate();
    this.buildField(seed);
    this.buildSegments();
    const N = this.W * this.H;
    this.reveal = new Float32Array(N);
    this.mem = new Float32Array(N);
    this.lastTile = -1;
  }

  idx(i, j) { return j * this.W + i; }
  solidAt(i, j) {
    if (i < 0 || j < 0 || i >= this.W || j >= this.H) return 1;
    return this.g[j * this.W + i];
  }
  // density at a world position: bilinear on the fine field, so it matches the drawn contour
  density(x, y) {
    const q = SUB / this.S, u = x * q, v = y * q, W = this.FW;
    const i = Math.floor(u), j = Math.floor(v);
    if (!(i >= 0 && j >= 0 && i < W - 1 && j < this.FH - 1)) return 1;
    const fx = u - i, fy = v - j, f = this.ff, k = j * W + i;
    const top = f[k] + (f[k + 1] - f[k]) * fx;
    const bot = f[k + W] + (f[k + W + 1] - f[k + W]) * fx;
    return top + (bot - top) * fy;
  }
  solidWorld(x, y) { return this.density(x, y) >= 0.5 ? 1 : 0; }
  tileOf(x, y) { return [clamp(Math.round(x / this.S), 0, this.W - 1), clamp(Math.round(y / this.S), 0, this.H - 1)]; }

  // wavy border margin so the map edge never shows up as a long straight wall
  margin(t, side) {
    const ph = this.mph || (this.mph = [this.rng() * 10, this.rng() * 10, this.rng() * 10, this.rng() * 10]);
    return 2.6 + 1.1 * (1 + Math.sin(t * 0.23 + ph[side])) + 0.9 * (1 + Math.sin(t * 0.61 + ph[side] * 2.3));
  }
  carve(g, cx, cy, r) {
    const { W, H } = this;
    for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++)
      for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
        if (i < this.margin(j, 0) || i > W - 1 - this.margin(j, 1) || j < this.margin(i, 2) || j > H - 1 - this.margin(i, 3)) continue;
        if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) g[j * W + i] = 0;
      }
  }

  generate() {
    const { W, H, rng } = this;
    for (let attempt = 0; attempt < 30; attempt++) {
      let g = new Uint8Array(W * H);
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++)
          g[j * W + i] = i < this.margin(j, 0) || i > W - 1 - this.margin(j, 1) || j < this.margin(i, 2) || j > H - 1 - this.margin(i, 3) ? 1 : rng() < 0.485 ? 1 : 0;

      // main winding route (worm) from left to right
      const path = [];
      let x = 5, y = H * (0.25 + rng() * 0.5), a = 0;
      while (x < W - 6) {
        a += (rng() - 0.5) * 0.9;
        a = clamp(a, -1.2, 1.2);
        // gently pull back toward the vertical middle band
        if (y < 8) a = Math.abs(a); if (y > H - 8) a = -Math.abs(a);
        x += Math.cos(a) * 1.0; y += Math.sin(a) * 1.6;
        y = clamp(y, 5, H - 6);
        path.push([x, y]);
        this.carve(g, x, y, 1.6 + rng() * 1.4);
      }
      // side branches and chambers
      const branches = 3 + Math.floor(rng() * 3);
      for (let b = 0; b < branches; b++) {
        let [bx, by] = path[Math.floor(rng() * path.length)];
        let ba = rng() * TAU;
        const len = 20 + rng() * 40;
        for (let s = 0; s < len; s++) {
          ba += (rng() - 0.5) * 0.7;
          bx = clamp(bx + Math.cos(ba), 4, W - 5); by = clamp(by + Math.sin(ba), 4, H - 5);
          this.carve(g, bx, by, 1.3 + rng() * 1.2);
        }
        this.carve(g, bx, by, 3 + rng() * 3);
      }
      const rooms = 3 + Math.floor(rng() * 4);
      for (let r = 0; r < rooms; r++) {
        const [rx, ry] = path[Math.floor(rng() * path.length)];
        this.carve(g, rx + (rng() - 0.5) * 10, ry + (rng() - 0.5) * 10, 3 + rng() * 4);
      }

      // cellular automata smoothing
      for (let it = 0; it < 5; it++) {
        const n = new Uint8Array(W * H);
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) { n[j * W + i] = 1; continue; }
            let c = 0;
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) c += g[(j + dj) * W + i + di];
            n[j * W + i] = c >= 5 ? 1 : 0;
          }
        g = n;
      }
      // re-carve thin route to guarantee connectivity
      for (const [px, py] of path) this.carve(g, px, py, 1.35);
      const [sx, sy] = path[0];
      this.carve(g, sx, sy, 3.2);

      // smooth density field → organic contours. g is re-derived from f so
      // the binary grid and the drawn outline always agree at grid points.
      const f = new Float32Array(W * H);
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = j * W + i;
          if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) { f[k] = 1; continue; }
          f[k] = (4 * g[k] + 2 * (g[k - 1] + g[k + 1] + g[k - W] + g[k + W]) + (g[k - W - 1] + g[k - W + 1] + g[k + W - 1] + g[k + W + 1])) / 16;
        }
      for (let k = 0; k < W * H; k++) g[k] = f[k] >= 0.5 ? 1 : 0;

      // keep only region connected to start
      const start = Math.round(sy) * W + Math.round(sx);
      if (g[start]) continue;
      const distArr = this.bfs(g, start);
      let open = 0;
      for (let k = 0; k < W * H; k++) {
        if (g[k] === 0 && distArr[k] < 0) { g[k] = 1; f[k] = 1; }
        if (g[k] === 0) open++;
      }
      if (open < W * H * 0.26 && attempt < 29) continue;

      this.f = f;
      this.g = g;
      this.startTile = start;
      this.dist = this.bfs(g, start);
      // exit: farthest open tile with clearance
      let best = -1, bestD = -1;
      for (let k = 0; k < W * H; k++) {
        if (this.dist[k] > bestD && this.clearance(k % W, Math.floor(k / W), 2)) { bestD = this.dist[k]; best = k; }
      }
      this.exitTile = best;
      this.maxDist = bestD;
      return;
    }
  }

  clearance(i, j, r) {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (this.solidAt(i + di, j + dj)) return false;
    return true;
  }

  bfs(g, start) {
    const { W, H } = this;
    const d = new Int32Array(W * H).fill(-1);
    const q = new Int32Array(W * H);
    let h = 0, t = 0;
    if (g[start]) return d;
    d[start] = 0; q[t++] = start;
    while (h < t) {
      const k = q[h++];
      const i = k % W, j = (k / W) | 0;
      const nd = d[k] + 1;
      if (i > 0 && !g[k - 1] && d[k - 1] < 0) { d[k - 1] = nd; q[t++] = k - 1; }
      if (i < W - 1 && !g[k + 1] && d[k + 1] < 0) { d[k + 1] = nd; q[t++] = k + 1; }
      if (j > 0 && !g[k - W] && d[k - W] < 0) { d[k - W] = nd; q[t++] = k - W; }
      if (j < H - 1 && !g[k + W] && d[k + W] < 0) { d[k + W] = nd; q[t++] = k + W; }
    }
    return d;
  }
  // flow field toward a world position
  flow(x, y) {
    let [i, j] = this.tileOf(x, y);
    let k = j * this.W + i;
    if (this.g[k]) { // nudge to nearest open neighbor
      for (let r = 1; r < 4 && this.g[k]; r++)
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++)
          if (!this.solidAt(i + di, j + dj)) { k = (j + dj) * this.W + i + di; }
    }
    return this.bfs(this.g, k);
  }
  // direction (unit) to step along a flow field from world position
  flowDir(field, x, y) {
    const [i, j] = this.tileOf(x, y);
    const W = this.W;
    let best = field[j * W + i], bi = i, bj = j;
    if (best < 0) best = 1e9;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (this.solidAt(ni, nj)) continue;
        if (di && dj && (this.solidAt(i + di, j) || this.solidAt(i, j + dj))) continue;
        const v = field[nj * W + ni];
        if (v >= 0 && v < best) { best = v; bi = ni; bj = nj; }
      }
    const dx = bi * this.S - x, dy = bj * this.S - y;
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l, best];
  }

  // pick spawn spots: open, with clearance, far from start, spaced apart
  spawnPoints(n, minFromStart, spacing, clear = 1, avoid = []) {
    const { W, H, rng } = this;
    const pts = [];
    const S = this.S;
    let tries = 0;
    while (pts.length < n && tries++ < 6000) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = 2 + Math.floor(rng() * (H - 4));
      const k = j * W + i;
      if (this.g[k] || this.dist[k] < minFromStart) continue;
      if (!this.clearance(i, j, clear)) continue;
      const x = i * S, y = j * S;
      let okp = true;
      for (const p of pts) if (dist(p.x, p.y, x, y) < spacing) { okp = false; break; }
      for (const p of avoid) if (dist(p.x, p.y, x, y) < spacing * 0.6) { okp = false; break; }
      if (!okp) { if (tries > 4000) spacing *= 0.98; continue; }
      pts.push({ x, y, d: this.dist[k] });
    }
    return pts;
  }

  // currents: segments of the start→exit route whose water flows toward the exit
  buildCurrents(count, ex, ey) {
    const { S, rng } = this;
    const field = this.flow(ex, ey);
    const si = this.startTile % this.W, sj = Math.floor(this.startTile / this.W);
    let x = si * S, y = sj * S;
    const path = [];
    for (let step = 0; step < 4000 && Math.hypot(x - ex, y - ey) > 60; step++) {
      const [dx, dy] = this.flowDir(field, x, y);
      x += dx * S * 0.5; y += dy * S * 0.5;
      if (step % 2 === 0) path.push([x, y]);
    }
    const out = [];
    const L = 20, lo = 14, hi = path.length - 10 - L;
    for (let tries = 0; out.length < count && tries < 60 && hi > lo; tries++) {
      const a = lo + Math.floor(rng() * (hi - lo));
      if (out.some((c) => Math.abs(c.start - a) < L + 6)) continue;
      const pts = path.slice(a, a + L);
      const [ti, tj] = this.tileOf(pts[L >> 1][0], pts[L >> 1][1]);
      if (!this.clearance(ti, tj, 1)) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [px, py] of pts) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
      out.push({ start: a, pts, box: [x0 - 60, y0 - 60, x1 + 60, y1 + 60], t: rng() * 10 });
    }
    return out;
  }

  // anchor points on cave floors/ceilings for decorative flora
  floraSpots(n) {
    const { W, H, S, rng, f } = this;
    const out = [];
    for (let tries = 0; tries < n * 30 && out.length < n; tries++) {
      const i = 2 + Math.floor(rng() * (W - 4)), j = 2 + Math.floor(rng() * (H - 4));
      const k = j * W + i;
      if (this.g[k]) continue;
      const up = this.g[k + W] ? 1 : this.g[k - W] ? -1 : 0;
      if (!up) continue;
      const k2 = up > 0 ? k + W : k - W;
      const t = clamp((0.5 - f[k]) / ((f[k2] - f[k]) || 1), 0, 1);
      const x = i * S + (rng() - 0.5) * S * 0.6;
      let y = j * S + up * t * S, n = 0;
      // root it on the real surface: out of the rock if buried, onto it if floating
      while (n < 20 && this.solidWorld(x, y)) { y -= up; n++; }
      while (n < 20 && !this.solidWorld(x, y + up)) { y += up; n++; }
      if (n >= 20) continue;
      out.push({ x, y, up, seed: rng() });
    }
    return out;
  }

  // how far the rock face at a floor/ceiling point tips from level, so things grow out of it, not up it
  leanAt(x, y, up) {
    const e = 9, nx = this.density(x - e, y) - this.density(x + e, y), ny = this.density(x, y - e) - this.density(x, y + e);
    return clamp(Math.atan2(nx, Math.max(0.001, -ny * up)), -0.9, 0.9);
  }

  // ── Fine density field ─────────────────────────────────────────────────
  // The tile field `f` upsampled with Catmull-Rom (smooth curves, exact at tile centres) plus a
  // little seeded noise for a weathered edge. Drawing, collision and the stone bake all read this
  // one field, so they always agree. Near tile centres the noise fades out: `g` stays the truth
  // for pathing and sonar.
  buildField(seed) {
    const { W, H, f } = this, FW = (this.FW = (W - 1) * SUB + 1), FH = (this.FH = (H - 1) * SUB + 1);
    const cr = [];
    for (let s = 0; s < SUB; s++) {
      const t = s / SUB, t2 = t * t, t3 = t2 * t;
      cr.push([(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]);
    }
    // separable: rows first, then columns
    const tmp = new Float32Array(FW * H), ff = (this.ff = new Float32Array(FW * FH));
    for (let j = 0; j < H; j++) for (let x = 0; x < FW; x++) {
      const i = (x / SUB) | 0, c = cr[x % SUB], r = j * W;
      tmp[j * FW + x] = c[0] * f[r + Math.max(0, i - 1)] + c[1] * f[r + i] + c[2] * f[r + Math.min(W - 1, i + 1)] + c[3] * f[r + Math.min(W - 1, i + 2)];
    }
    // two octaves of value noise on a small wrapped lattice (own RNG: the level layout is untouched)
    const L = 64, rnd2 = mulberry32((seed ^ 0x2f6e2b1) >>> 0), lat = Float32Array.from({ length: L * L }, () => rnd2() - 0.5);
    const noise = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = lat[(j & 63) * L + (i & 63)], b = lat[(j & 63) * L + ((i + 1) & 63)], c = lat[((j + 1) & 63) * L + (i & 63)], d = lat[((j + 1) & 63) * L + ((i + 1) & 63)];
      return a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v;
    };
    for (let y = 0; y < FH; y++) {
      const j = (y / SUB) | 0, c = cr[y % SUB], wy = Math.min(y % SUB, SUB - (y % SUB)) / SUB;
      const r0 = Math.max(0, j - 1) * FW, r1 = j * FW, r2 = Math.min(H - 1, j + 1) * FW, r3 = Math.min(H - 1, j + 2) * FW;
      for (let x = 0; x < FW; x++) {
        let v = c[0] * tmp[r0 + x] + c[1] * tmp[r1 + x] + c[2] * tmp[r2 + x] + c[3] * tmp[r3 + x];
        if (v > 0.3 && v < 0.7) { // only the edge needs weathering
          const wx = Math.min(x % SUB, SUB - (x % SUB)) / SUB, w = Math.min(1, (wx + wy) * 2);
          v += (noise(x * 0.17, y * 0.17) * 0.13 + noise(x * 0.43 + 31, y * 0.43 + 17) * 0.07) * w;
        }
        ff[y * FW + x] = v;
      }
    }
  }

  // the edge noise can pinch off a pebble or a bubble a few px wide: erase it from the field
  // (never one that holds a tile centre, which pathing knows about)
  dropSpeck(px, py, a, b) {
    let len = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let n = a; n < b; n++) {
      if ((len += Math.hypot(px[n + 1] - px[n], py[n + 1] - py[n])) > 45) return false;
      x0 = Math.min(x0, px[n]); x1 = Math.max(x1, px[n]); y0 = Math.min(y0, py[n]); y1 = Math.max(y1, py[n]);
    }
    const s = this.S / SUB, hit = [];
    for (let j = Math.ceil(y0 / s); j * s <= y1; j++) for (let i = Math.ceil(x0 / s); i * s <= x1; i++) {
      let inside = false;
      for (let n = a; n < b; n++) if ((py[n] > j * s) !== (py[n + 1] > j * s) && i * s < px[n] + ((px[n + 1] - px[n]) * (j * s - py[n])) / (py[n + 1] - py[n])) inside = !inside;
      if (!inside) continue;
      if (i % SUB === 0 && j % SUB === 0) return false;
      hit.push(j * this.FW + i);
    }
    for (const k of hit) this.ff[k] = this.ff[k] >= 0.5 ? 0.49 : 0.51;
    return true;
  }

  // ── Marching squares outlines ──────────────────────────────────────────
  // Traces the fine field into closed chains of points (px, py), with a second copy pushed a few
  // px into the rock (ix, iy). `segs`/`cellSegs` index the same outline for collision, by tile.
  buildSegments() {
    const { W, H, S, FW, FH, ff: F } = this, s = S / SUB;
    // a contour vertex sits on a grid edge: 2k = edge to the right of point k, 2k+1 = edge below it
    const link = new Int32Array(FW * FH * 4).fill(-1), used = [];
    const join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (link[p * 2] < 0) { link[p * 2] = q; used.push(p); } else link[p * 2 + 1] = q; } };
    for (let j = 0; j < FH - 1; j++)
      for (let i = 0; i < FW - 1; i++) {
        const k = j * FW + i;
        const c = (F[k] >= 0.5 ? 8 : 0) + (F[k + 1] >= 0.5 ? 4 : 0) + (F[k + FW + 1] >= 0.5 ? 2 : 0) + (F[k + FW] >= 0.5 ? 1 : 0);
        if (c === 0 || c === 15) continue;
        const T = 2 * k, B = 2 * (k + FW), Lf = 2 * k + 1, R = 2 * (k + 1) + 1;
        switch (c) {
          case 1: case 14: join(Lf, B); break; case 2: case 13: join(B, R); break; case 3: case 12: join(Lf, R); break;
          case 4: case 11: join(T, R); break; case 6: case 9: join(T, B); break; case 7: case 8: join(Lf, T); break;
          case 5: join(Lf, T); join(B, R); break; case 10: join(T, R); join(Lf, B); break;
        }
      }
    const at = (e) => {
      const k = e >> 1, x = (k % FW) * s, y = ((k / FW) | 0) * s, a = F[k], b = F[e & 1 ? k + FW : k + 1], d = b - a;
      const t = Math.abs(d) < 1e-6 ? 0.5 : clamp((0.5 - a) / d, 0.05, 0.95);
      return e & 1 ? [x, y + t * s] : [x + t * s, y];
    };
    const px = [], py = [], segs = [], seen = new Uint8Array(FW * FH * 2);
    this.cellSegs = new Array(W * H);
    this.chunks = []; // runs of the outline with a bounding box, for culling
    const CH = 24;
    for (const e0 of used) {
      if (seen[e0]) continue;
      const a0 = px.length; let e = e0;
      while (e >= 0 && !seen[e]) { seen[e] = 1; const [x, y] = at(e); px.push(x); py.push(y); const n = link[e * 2]; e = n >= 0 && !seen[n] ? n : link[e * 2 + 1]; }
      px.push(px[a0]); py.push(py[a0]); // close the loop
      const b0 = px.length - 1;
      if (this.dropSpeck(px, py, a0, b0)) { px.length = py.length = a0; continue; }
      for (let n = a0; n < b0; n++) {
        const id = segs.length / 4; segs.push(px[n], py[n], px[n + 1], py[n + 1]);
        const ci = Math.floor((py[n] + py[n + 1]) / 2 / S) * W + Math.floor((px[n] + px[n + 1]) / 2 / S);
        (this.cellSegs[ci] || (this.cellSegs[ci] = [])).push(id);
      }
      for (let n = a0; n < b0; n += CH) {
        const m = Math.min(b0, n + CH); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let q = n; q <= m; q++) { x0 = Math.min(x0, px[q]); x1 = Math.max(x1, px[q]); y0 = Math.min(y0, py[q]); y1 = Math.max(y1, py[q]); }
        this.chunks.push({ a: n, b: m, x0, y0, x1, y1, c0: a0, c1: b0 });
      }
    }
    this.segs = new Float32Array(segs);
    this.px = Float32Array.from(px); this.py = Float32Array.from(py);
    // the outline offset 6 px into the rock, for the soft rock-body glow
    const ix = (this.ix = new Float32Array(px.length)), iy = (this.iy = new Float32Array(px.length));
    for (const c of this.chunks) for (let n = c.a; n <= c.b; n++) {
      const p = n > c.c0 ? n - 1 : c.c1 - 1, q = n < c.c1 ? n + 1 : c.c0 + 1;
      let nx = -(py[q] - py[p]), ny = px[q] - px[p]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      if (this.density(px[n] + nx * 4, py[n] + ny * 4) < this.density(px[n] - nx * 4, py[n] - ny * 4)) { nx = -nx; ny = -ny; }
      ix[n] = px[n] + nx * 6; iy[n] = py[n] + ny * 6;
    }
    // per-cell random "rock grain" seed for texture details
    this.grain = new Float32Array(W * H);
    for (let k = 0; k < W * H; k++) this.grain[k] = this.rng();
  }

  // ── Sonar raycast through tile grid (DDA) ──────────────────────────────
  raycast(x, y, dx, dy, maxD) {
    const S = this.S;
    const ux = x / S + 0.5, uy = y / S + 0.5;
    let i = Math.floor(ux), j = Math.floor(uy);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
    const tDX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDY = dy === 0 ? Infinity : Math.abs(1 / dy);
    let tMaxX = dx === 0 ? Infinity : dx > 0 ? (i + 1 - ux) * tDX : (ux - i) * tDX;
    let tMaxY = dy === 0 ? Infinity : dy > 0 ? (j + 1 - uy) * tDY : (uy - j) * tDY;
    const maxT = maxD / S;
    let t = 0;
    // (the start tile is never tested: smooth contours mean you can stand
    // in open water whose nearest grid point is technically solid)
    while (t < maxT) {
      if (tMaxX < tMaxY) { i += stepX; t = tMaxX; tMaxX += tDX; }
      else { j += stepY; t = tMaxY; tMaxY += tDY; }
      if (this.solidAt(i, j)) {
        this.lastTile = i >= 0 && j >= 0 && i < this.W && j < this.H ? j * this.W + i : -1;
        return Math.min(t * S, maxD);
      }
    }
    this.lastTile = -1;
    return maxD;
  }
  los(x1, y1, x2, y2) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    if (d < 1) return true;
    return this.raycast(x1, y1, (x2 - x1) / d, (y2 - y1) / d, d) >= d - 2;
  }

  revealTile(k, v) {
    const W = this.W, R = this.reveal, M = this.mem;
    const set = (kk, vv) => { if (kk >= 0 && kk < R.length) { if (R[kk] < vv) R[kk] = vv; if (M[kk] < vv) M[kk] = vv; } };
    set(k, v);
    set(k - 1, v * 0.9); set(k + 1, v * 0.9); set(k - W, v * 0.9); set(k + W, v * 0.9);
    set(k - W - 1, v * 0.7); set(k - W + 1, v * 0.7); set(k + W - 1, v * 0.7); set(k + W + 1, v * 0.7);
  }
  decay(dt, rate) {
    const R = this.reveal;
    const r = dt * rate;
    for (let k = 0; k < R.length; k++) if (R[k] > 0) R[k] = Math.max(0, R[k] - r);
  }

  // ── Collision: circle vs wall segments ─────────────────────────────────
  collide(e, r, bounce = 0.2) {
    const S = this.S, W = this.W, segs = this.segs;
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      const ci = Math.floor(e.x / S), cj = Math.floor(e.y / S);
      for (let j = cj - 1; j <= cj + 1; j++)
        for (let i = ci - 1; i <= ci + 1; i++) {
          if (i < 0 || j < 0 || i >= W || j >= this.H) continue;
          const list = this.cellSegs[j * W + i];
          if (!list) continue;
          for (let n = 0; n < list.length; n++) {
            const o = list[n] * 4;
            const x1 = segs[o], y1 = segs[o + 1], x2 = segs[o + 2], y2 = segs[o + 3];
            const sx = x2 - x1, sy = y2 - y1;
            const l2 = sx * sx + sy * sy;
            let t = ((e.x - x1) * sx + (e.y - y1) * sy) / l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = x1 + sx * t, py = y1 + sy * t;
            const dx = e.x - px, dy = e.y - py;
            const d2 = dx * dx + dy * dy;
            if (d2 < r * r && d2 > 1e-6) {
              const d = Math.sqrt(d2);
              const nx = dx / d, ny = dy / d;
              e.x += nx * (r - d); e.y += ny * (r - d);
              const vn = e.vx * nx + e.vy * ny;
              if (vn < 0) { e.vx -= nx * vn * (1 + bounce); e.vy -= ny * vn * (1 + bounce); }
              hit = true;
            }
          }
        }
    }
    // safety: never end up inside rock
    // (the last safe spot is normally a frame ago; if the body was teleported it can be far away,
    // so then search outward for the nearest open water instead of snapping back across the map)
    if (this.solidWorld(e.x, e.y)) {
      if (e.safeX !== undefined && Math.hypot(e.x - e.safeX, e.y - e.safeY) < 120) { e.x = e.safeX; e.y = e.safeY; e.vx *= -0.3; e.vy *= -0.3; }
      else {
        found: for (let rr = 4; rr <= 120; rr += 4) for (let a = 0; a < 6.283; a += 0.4) {
          const x = e.x + Math.cos(a) * rr, y = e.y + Math.sin(a) * rr;
          if (!this.solidWorld(x, y)) { e.x = x; e.y = y; e.vx *= -0.3; e.vy *= -0.3; e.safeX = x; e.safeY = y; break found; }
        }
      }
    } else { e.safeX = e.x; e.safeY = e.y; }
    return hit;
  }
}
