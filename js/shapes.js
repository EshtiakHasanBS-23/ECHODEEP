'use strict';
// ── Cave architecture ────────────────────────────────────────────────────
// Every depth is built to its own plan, then weathered by the same smoothing, so a place is
// recognisable from its walls and not only from its colour. A plan fills the grid `g` (1 = rock)
// and returns `path`: points [x, y, r] that are cut open again after smoothing, which is what
// guarantees the level hangs together. path[0] is where you arrive.
const Shapes = (() => {
  // smooth value noise in 0..1
  const noise = (rng) => {
    const N = 64, t = new Float32Array(N * N); for (let k = 0; k < t.length; k++) t[k] = rng();
    const at = (i, j) => t[(j & 63) * N + (i & 63)], s = (u) => u * u * (3 - 2 * u);
    return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
  };
  const fill = (lv, g, solid) => { const { W, H } = lv; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) g[j * W + i] = lv.inside(i, j) && !solid(i, j) ? 0 : 1; };
  // a tunnel that wanders a little between two points
  const link = (lv, path, a, b, r, sway = 2) => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))), nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n, p = lv.rng() * TAU, w = 1 + lv.rng() * 1.5;
    for (let s = 0; s <= n; s++) { const u = s / n, o = Math.sin(p + u * w * TAU) * Math.sin(u * Math.PI) * sway; path.push([a[0] + (b[0] - a[0]) * u + nx * o, a[1] + (b[1] - a[1]) * u + ny * o, r]); }
  };
  // a winding route from the left edge to the right one
  const worm = (lv, path) => {
    const { W, H, rng } = lv; let x = 6, y = H * (0.25 + rng() * 0.5), a = 0;
    while (x < W - 7) {
      a = clamp(a + (rng() - 0.5) * 0.9, -1.2, 1.2);
      if (y < 8) a = Math.abs(a); if (y > H - 8) a = -Math.abs(a);
      x += Math.cos(a); y = clamp(y + Math.sin(a) * 1.6, 6, H - 7); path.push([x, y, 1.6 + rng() * 0.8]);
    }
  };
  // stacked galleries; returns the centre line and half-height of each at column i
  const galleries = (lv, n, half, wave) => {
    const { H, rng } = lv, nz = noise(rng), gap = (H - 8) / n, ph = rng() * TAU;
    return Array.from({ length: n }, (_, b) => ({
      mid: (i) => 4 + gap * (b + 0.5) + Math.sin(i * 0.07 + ph + b * 1.3) * wave + (nz(i / 11, b * 7) - 0.5) * wave * 1.6,
      half: (i) => half * (0.65 + 0.7 * nz(i / 9, b * 7 + 3)),
    }));
  };
  const shafts = (lv, path, bands, every) => { // openings between neighbouring galleries
    const { W, rng } = lv;
    for (let b = 1; b < bands.length; b++) for (let x = 9 + rng() * every * 0.6; x < W - 8; x += every * (0.7 + rng() * 0.6)) link(lv, path, [x, bands[b - 1].mid(x)], [clamp(x + (rng() - 0.5) * 8, 7, W - 8), bands[b].mid(x)], 2.1 + rng() * 0.8, 1.5);
  };
  const along = (lv, path, band) => { for (let i = 6; i < lv.W - 6; i++) path.push([i, band.mid(i), 1.7]); };

  // uneven spans that add up to `len`, from 4: returns the n+1 edges
  const spans = (rng, n, len, vary) => { const w = Array.from({ length: n }, () => 1 + (rng() - 0.5) * vary), t = w.reduce((a, b) => a + b, 0), e = [4]; for (const v of w) e.push(e[e.length - 1] + v / t * len); return e; };
  const cellOf = (e, v) => { let k = 0; while (k < e.length - 2 && v >= e[k + 1]) k++; return k; };

  const PLANS = {
    // long flat ledges with open water between them
    shelf(lv, g) {
      const n = noise(lv.rng), m = noise(lv.rng), path = [];
      fill(lv, g, (i, j) => n(i / 15, j / 4.2) * 0.8 + m(i / 5, j / 3) * 0.2 > 0.555);
      worm(lv, path); return path;
    },
    // tall narrow galleries between hanging curtains of rock
    catacomb(lv, g) {
      const { W, H, rng } = lv, n = noise(rng), m = noise(rng), path = [];
      fill(lv, g, (i, j) => n(i / 4.6 + Math.sin(j * 0.11) * 0.5, j / 14) * 0.82 + m(i / 4, j / 4) * 0.18 > 0.525);
      worm(lv, path);
      for (const v of [0.2, 0.5, 0.8]) link(lv, path, [7, H * v], [W - 8, H * v + (rng() - 0.5) * 8], 1.9, 4);
      return path;
    },
    // great empty halls joined by thin tunnels
    halls(lv, g) {
      const { W, H, rng } = lv, rooms = [], path = [], want = Math.round(W * H / 480); fill(lv, g, () => true);
      for (let t = 0; t < 900 && rooms.length < want; t++) {
        const r = 6.5 + rng() * 5.5, x = 6 + r * 0.8 + rng() * (W - 12 - r * 1.6), y = 5 + r * 0.6 + rng() * (H - 10 - r * 1.2);
        if (rooms.every((q) => Math.hypot(q.x - x, (q.y - y) * 1.25) > (q.r + r) * 1.02 + 3)) rooms.push({ x, y, r: r * 1.12, sq: 0.74 + rng() * 0.2 });
      }
      const n = noise(rng);
      for (const q of rooms) for (let j = Math.floor(q.y - q.r); j <= q.y + q.r; j++) for (let i = Math.floor(q.x - q.r); i <= q.x + q.r; i++)
        if (lv.inside(i, j) && Math.hypot(i - q.x, (j - q.y) / q.sq) < q.r * (0.78 + 0.4 * n(i / 4, j / 4))) g[j * W + i] = 0;
      rooms.sort((a, b) => a.x - b.x); path.push([rooms[0].x, rooms[0].y, 3]);
      const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), joined = [rooms[0]], left = rooms.slice(1), pairs = new Set();
      const join = (a, b) => { pairs.add(rooms.indexOf(a) + '-' + rooms.indexOf(b)); link(lv, path, [a.x, a.y], [b.x, b.y], 2.3 + rng() * 0.8, 2.5); };
      while (left.length) { let bd = 1e9, ba, bb; for (const a of joined) for (const b of left) if (d(a, b) < bd) { bd = d(a, b); ba = a; bb = b; } join(ba, bb); joined.push(bb); left.splice(left.indexOf(bb), 1); }
      // loops, so nothing that hunts you can simply cork the only way out
      for (const a of rooms) for (const b of rooms.filter((q) => q !== a).sort((p, q) => d(a, p) - d(a, q)).slice(0, 3)) if (!pairs.has(rooms.indexOf(a) + '-' + rooms.indexOf(b)) && !pairs.has(rooms.indexOf(b) + '-' + rooms.indexOf(a)) && rng() < 0.8) join(a, b);
      return path;
    },
    // rolling terraces, one above another
    terraces(lv, g) {
      const bands = galleries(lv, Math.max(3, Math.round(lv.H / 15)), 5.4, 3.4), m = noise(lv.rng), path = [];
      fill(lv, g, (i, j) => !bands.some((b) => { const q = (j - b.mid(i)) / b.half(i); return q > -1.15 && q < 0.9; }) || m(i / 4, j / 3.5) > 0.86);
      along(lv, path, bands[Math.floor(lv.rng() * bands.length)]);
      for (const b of bands) along(lv, path, b);
      shafts(lv, path, bands, 26); return path;
    },
    // sealed chambers, stacked like a hold, with doors between them
    vaults(lv, g) {
      const { W, H, rng } = lv, nx = Math.round(W / 17), ny = Math.round(H / 14), ex = spans(rng, nx, W - 8, 0.9), ey = spans(rng, ny, H - 8, 0.8), path = [], rooms = [], at = (a, b) => rooms[b * nx + a], n = noise(rng), n2 = noise(rng);
      for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const w = (ex[a + 1] - ex[a]) / 2, h = (ey[b + 1] - ey[b]) / 2; rooms.push({ a, b, x: ex[a] + w, y: ey[b] + h, w: w - 1.2 - rng() * 1.8, h: h - 1.1 - rng() * 1.6, on: false }); }
      // the pressure has bent every wall a little
      fill(lv, g, (i, j) => { const x = i + (n(i / 9, j / 9) - 0.5) * 5.5, y = j + (n2(i / 9, j / 9) - 0.5) * 5.5, q = at(cellOf(ex, x), cellOf(ey, y)), dx = Math.abs(x - q.x) / q.w, dy = Math.abs(y - q.y) / q.h; return dx > 1 || dy > 1 || dx + dy > 1.7; });
      const door = (p, q) => {
        const up = p.a === q.a, o = (rng() - 0.5) * (up ? p.w : p.h) * 0.9, m = up ? [(p.x + q.x) / 2 + o, (p.y + q.y) / 2] : [(p.x + q.x) / 2, (p.y + q.y) / 2 + o], burst = rng() < 0.22;
        link(lv, path, [p.x, p.y], m, 1.8, 0.6); link(lv, path, m, [q.x, q.y], 1.8, 0.6);
        if (burst) path.wide.push([m[0], m[1], 4 + rng() * 1.6]); // a wall that gave way: two vaults become one
      };
      path.wide = [];
      const s = at(Math.floor(rng() * nx), 0), stack = [s]; s.on = true; path.push([s.x, s.y, 3]);
      const near = (p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => (p.a + x >= 0 && p.a + x < nx && p.b + y >= 0 && p.b + y < ny ? at(p.a + x, p.b + y) : null)).filter(Boolean);
      // a random spanning tree from the top, plus spare doors
      while (stack.length) { const p = stack[stack.length - 1], o = near(p).filter((q) => !q.on); if (!o.length) { stack.pop(); continue; } const q = o[Math.floor(rng() * o.length)]; q.on = true; door(p, q); stack.push(q); }
      for (const p of rooms) for (const q of near(p)) if ((q.a > p.a || q.b > p.b) && rng() < 0.32) door(p, q);
      for (const [x, y, r] of path.wide) lv.carve(g, x, y, r);
      return path;
    },
    // wide jaws: fangs from the roof and the floor of every gallery
    teeth(lv, g) {
      const { rng } = lv, bands = galleries(lv, Math.max(2, Math.round(lv.H / 24)), 9.5, 3), path = [];
      const rows = bands.map(() => [0, 1].map(() => { const t = []; for (let x = 6 + rng() * 6; x < lv.W - 6; x += 7 + rng() * 6) t.push({ x, w: 2.4 + rng() * 1.6, l: 0.45 + rng() * 0.5, k: (rng() - 0.5) * 3 }); return t; }));
      fill(lv, g, (i, j) => !bands.some((b, n) => {
        const m = b.mid(i), h = b.half(i), q = (j - m) / h; if (Math.abs(q) > 1) return false;
        const row = rows[n][q < 0 ? 0 : 1], u = 1 - Math.abs(q); // 0 at the gum, 1 at the centre line
        return !row.some((t) => u < t.l && Math.abs(i - t.x - t.k * u) < t.w * (1 - u / t.l) + 0.6);
      }));
      along(lv, path, bands[Math.floor(rng() * bands.length)]);
      for (const b of bands) along(lv, path, b);
      shafts(lv, path, bands, 24); return path;
    },
    // a high nave with aisles on either side, carried on piers and round arches
    cathedral(lv, g) {
      const { W, H, rng } = lv, path = [], n = noise(rng), n2 = noise(rng);
      const nw = 17 + rng() * 6, nx = W * (0.36 + rng() * 0.28) - nw / 2; // the nave: where it stands, how wide
      const sides = [[4, nx], [nx + nw, W - 4]].map(([x0, x1]) => {
        const len = x1 - x0, bays = Math.max(1, Math.round(len / 18)), tiers = Math.max(2, Math.round(H / (23 + rng() * 7)));
        return { x0, bays, tiers, ex: spans(rng, bays, len, 0.7).map((v) => v - 4 + x0), ey: spans(rng, tiers, H - 8, 0.8) };
      });
      const mid = nx + nw / 2;
      fill(lv, g, (i, j) => {
        const x = i + (n(i / 8, j / 8) - 0.5) * 3.2, y = j + (n2(i / 8, j / 8) - 0.5) * 3.2, t = Math.abs(x - mid) / (nw / 2);
        if (t < 1) return y < 5 + 12 * t * t; // open from floor to vault
        const q = sides[x < mid ? 0 : 1], a = cellOf(q.ex, x), b = cellOf(q.ey, y), w = q.ex[a + 1] - q.ex[a], h = q.ey[b + 1] - q.ey[b], u = ((x - q.ex[a]) / w) * 2 - 1, v = y - q.ey[b];
        if (Math.abs(u) > 1 - 3.6 / w) return true; // pier
        return v < 1 + Math.min(h * 0.45, w * 0.42) * (1 - Math.sqrt(Math.max(0, 1 - u * u))) || v > h - 1.8; // round arch above, floor below
      });
      const spot = (q, a, b) => [(q.ex[a] + q.ex[a + 1]) / 2, q.ey[b] + (q.ey[b + 1] - q.ey[b]) * 0.64];
      const s0 = rng() < 0.5 ? 0 : 1, q0 = sides[s0], first = spot(q0, s0 ? q0.bays - 1 : 0, rng() < 0.5 ? 0 : q0.tiers - 1); path.push([...first, 3]);
      sides.forEach((q, k) => {
        for (let b = 0; b < q.tiers; b++) { // every aisle opens on the nave, bay by bay
          for (let a = 1; a < q.bays; a++) link(lv, path, spot(q, a - 1, b), spot(q, a, b), 2.1 + rng() * 0.9, 0.5);
          const e = spot(q, k ? 0 : q.bays - 1, b); link(lv, path, e, [mid, e[1]], 2.3, 0);
          if (b) { const a = k ? q.bays - 1 : 0; for (let c = 0; c < q.bays; c++) if (c === a || rng() < 0.35) link(lv, path, spot(q, c, b - 1), spot(q, c, b), 1.9, 1); }
        }
      });
      // broken piers standing in the nave
      for (let y = 18 + rng() * 8; y < H - 14; y += 15 + rng() * 9) { const x = mid + (rng() - 0.5) * nw * 0.45, r = 1.8 + rng() * 1.2, h = 3 + rng() * 3; for (let j = Math.floor(y - h); j < y + h; j++) for (let i = Math.floor(x - r); i <= x + r; i++) g[j * W + i] = 1; }
      return path;
    },
    // rings around a hollow. The Rift waits in the middle, and the gaps never line up.
    rings(lv, g) {
      const { W, H, rng } = lv, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 4, n = noise(rng), rings = 3, core = R * 0.22, step = (R - core) / rings, path = [], turn = rng() < 0.5 ? 1 : -1;
      const rad = (i, j) => Math.hypot(i - cx, j - cy) + (n(i / 8, j / 8) - 0.5) * 5;
      const spokes = []; for (let k = 0; k < rings; k++) spokes.push([rng() * TAU, rng() * TAU]);
      fill(lv, g, (i, j) => {
        const r = rad(i, j); if (r < core) return false; if (r > R + 4) return n(i / 5 + 20, j / 5) > 0.5;
        const q = (r - core) / step, k = Math.min(rings - 1, Math.floor(q)), f = q - k;
        if (f < 0.27) return true; // a ring wall lies on the inner side of each band
        const a = Math.atan2(j - cy, i - cx); return spokes[k].some((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) * r < 1.8 && f < 0.52); // half-spokes narrow the ring without blocking it
      });
      const on = (k, a) => { const r = core + step * (k + 0.64); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
      let a = rng() * TAU; path.push([...on(rings - 1, a), 3]);
      for (let k = rings - 1; k >= 0; k--) { // walk each ring to its gap, on the far side from the last one
        const to = a + turn * (Math.PI * (0.75 + rng() * 0.35)); for (let t = 0; t <= 60; t++) path.push([...on(k, a + (to - a) * t / 60), 1.7]);
        for (const g2 of [to, to + TAU * (0.28 + rng() * 0.1), to - TAU * (0.28 + rng() * 0.1)]) { const p = on(k, g2); link(lv, path, p, k ? on(k - 1, g2) : [cx, cy], 2.8, 0.5); }
        for (let t = 0; t < 90; t++) path.push([...on(k, t / 90 * TAU), 1.5]);
        a = to;
      }
      path.exit = [Math.round(cx), Math.round(cy)]; return path;
    },
  };
  const ORDER = ['shelf', 'catacomb', 'halls', 'terraces', 'vaults', 'teeth', 'cathedral', 'rings'];
  const ASPECT = { shelf: 1.15, catacomb: 0.88, halls: 1, terraces: 1.12, vaults: 0.76, teeth: 1.05, cathedral: 0.9, rings: 0.76 }; // width stretch at equal area
  const ROOM = { halls: 1.08 }; // extra size where the plan leaves less open water
  // the plan a depth uses when nobody asks for another (endless depths do: see endlessBlend)
  const nameFor = (d) => ORDER[(d <= 8 ? d : 5 + ((d - 1) % 4)) - 1];
  return { PLANS, ORDER, ASPECT, ROOM, nameFor };
})();
