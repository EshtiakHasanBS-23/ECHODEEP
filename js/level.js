'use strict';
// ── Procedural cave: cellular automata + guaranteed winding route ────────
// Grid points are "tiles" centered at (i*S, j*S). Wall outlines are built
// with marching squares so they look organic; collision uses those segments.
const TILE = 28;

class Level {
  constructor(depth, seed) {
    this.depth = depth;
    this.S = TILE;
    this.rng = mulberry32(seed);
    const d = Math.min(depth, 10);
    this.W = Math.floor(92 + d * 9);
    this.H = Math.floor(60 + d * 4);
    this.generate();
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
  // bilinear sample of the density field — matches the drawn contour
  solidWorld(x, y) {
    const u = x / this.S, v = y / this.S;
    const i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= this.W - 1 || j >= this.H - 1) return 1;
    const fx = u - i, fy = v - j, W = this.W, f = this.f, k = j * W + i;
    const top = f[k] + (f[k + 1] - f[k]) * fx;
    const bot = f[k + W] + (f[k + W + 1] - f[k + W]) * fx;
    return top + (bot - top) * fy >= 0.5 ? 1 : 0;
  }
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
      out.push({ x: i * S + (rng() - 0.5) * S * 0.6, y: j * S + up * t * S, up, seed: rng() });
    }
    return out;
  }

  // ── Marching squares outlines ──────────────────────────────────────────
  buildSegments() {
    const { W, H, S } = this;
    const segs = [];
    this.cellSegs = new Array(W * H);
    const add = (ci, x1, y1, x2, y2) => {
      const id = segs.length / 4;
      segs.push(x1, y1, x2, y2);
      (this.cellSegs[ci] || (this.cellSegs[ci] = [])).push(id);
    };
    for (let j = 0; j < H - 1; j++)
      for (let i = 0; i < W - 1; i++) {
        const tl = this.g[j * W + i], tr = this.g[j * W + i + 1];
        const br = this.g[(j + 1) * W + i + 1], bl = this.g[(j + 1) * W + i];
        const c = tl * 8 + tr * 4 + br * 2 + bl;
        if (c === 0 || c === 15) continue;
        const x = i * S, y = j * S, F = this.f;
        const fTL = F[j * W + i], fTR = F[j * W + i + 1], fBR = F[(j + 1) * W + i + 1], fBL = F[(j + 1) * W + i];
        const it = (a, b) => { const d = b - a; return Math.abs(d) < 1e-6 ? 0.5 : clamp((0.5 - a) / d, 0.05, 0.95); };
        const T = [x + it(fTL, fTR) * S, y], R = [x + S, y + it(fTR, fBR) * S];
        const B = [x + it(fBL, fBR) * S, y + S], L = [x, y + it(fTL, fBL) * S];
        const ci = j * W + i;
        const s = (a, b) => add(ci, a[0], a[1], b[0], b[1]);
        switch (c) {
          case 1: s(L, B); break; case 2: s(B, R); break; case 3: s(L, R); break;
          case 4: s(T, R); break; case 5: s(L, T); s(B, R); break; case 6: s(T, B); break;
          case 7: s(L, T); break; case 8: s(L, T); break; case 9: s(T, B); break;
          case 10: s(T, R); s(L, B); break; case 11: s(T, R); break; case 12: s(L, R); break;
          case 13: s(B, R); break; case 14: s(L, B); break;
        }
      }
    this.segs = new Float32Array(segs);
    // inner band: each segment offset 5px into the rock (for a soft rock-body glow)
    const sin = new Float32Array(segs.length);
    for (let o = 0; o < segs.length; o += 4) {
      const x1 = segs[o], y1 = segs[o + 1], x2 = segs[o + 2], y2 = segs[o + 3];
      let nx = -(y2 - y1), ny = x2 - x1;
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      if (!this.solidWorld(mx + nx * 4, my + ny * 4)) { nx = -nx; ny = -ny; }
      sin[o] = x1 + nx * 6; sin[o + 1] = y1 + ny * 6; sin[o + 2] = x2 + nx * 6; sin[o + 3] = y2 + ny * 6;
    }
    this.segsIn = sin;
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
