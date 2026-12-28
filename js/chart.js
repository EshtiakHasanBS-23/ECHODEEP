// ── Chart: the map of what you have heard ─────────────────────────────────
// One drawing of the cave, used three ways: the corner map (follows you), the full chart
// (M, or tap the corner map on touch) and the end screens. It shows only rock you have revealed.
// The outline is the same smooth curve the game draws. It is kept as a bitmap and each newly
// heard stretch is added once, so an old chart costs nothing to keep.
const Chart = {
  K: 8,            // bitmap pixels per tile
  open: false, lv: null, fade: 1, t: 0,

  // the bitmap for a level, brought up to date with what has been heard
  layer(lv, col) {
    if (this.lv !== lv) {
      const c = document.createElement('canvas'); c.width = lv.W * this.K; c.height = lv.H * this.K;
      const f = document.createElement('canvas'); f.width = lv.W; f.height = lv.H;
      Object.assign(this, { lv, c, g: c.getContext('2d'), f, fg: f.getContext('2d'), box0: null, view: null, done: new Uint8Array(lv.px.length), img: new ImageData(lv.W, lv.H), t: 0 });
      this.g.lineCap = 'round';
    }
    if (this.t > 0) return this;
    this.t = 0.25;
    const { px, py, W, S } = lv, M = lv.mem, k = this.K / S, g = this.g, done = this.done;
    let any = false; g.beginPath();
    for (const ch of lv.chunks) for (let n = ch.a; n < ch.b; n++) {
      if (done[n]) continue;
      const i = Math.min(W - 2, (px[n] / S) | 0), j = Math.min(lv.H - 2, (py[n] / S) | 0), q = j * W + i;
      if (Math.max(M[q], M[q + 1], M[q + W], M[q + W + 1]) <= 0.05) continue;
      done[n] = 1; any = true;
      g.moveTo(px[n] * k, py[n] * k); g.lineTo(px[n + 1] * k, py[n + 1] * k);
    }
    if (any) {
      g.strokeStyle = `rgb(${col})`; g.lineWidth = this.K * 0.46; g.stroke();
      const d = this.img.data, [r, gg, b] = col.split(',').map(Number);
      // shading fades out where hearing stopped: how much of each tile's neighbourhood is known
      const R = 2, H = lv.H, sum = new Float32Array((W + 1) * (H + 1)), b0 = (this.box0 = [W, H, 0, 0]);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const h = M[j * W + i] > 0.05 ? 1 : 0; sum[(j + 1) * (W + 1) + i + 1] = h + sum[j * (W + 1) + i + 1] + sum[(j + 1) * (W + 1) + i] - sum[j * (W + 1) + i];
        if (h) { b0[0] = Math.min(b0[0], i); b0[1] = Math.min(b0[1], j); b0[2] = Math.max(b0[2], i); b0[3] = Math.max(b0[3], j); }
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x0 = Math.max(0, i - R), y0 = Math.max(0, j - R), x1 = Math.min(W, i + R + 1), y1 = Math.min(H, j + R + 1), w = W + 1, o = (j * W + i) * 4;
        const k = (sum[y1 * w + x1] - sum[y0 * w + x1] - sum[y1 * w + x0] + sum[y0 * w + x0]) / ((x1 - x0) * (y1 - y0));
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = k * (lv.g[j * W + i] ? 74 : 14);
      }
      this.fg.putImageData(this.img, 0, 0);
    }
    return this;
  },

  // draw it so that tile (x0,y0) lands on (ox,oy), at sc pixels per tile
  rock(g, ox, oy, sc) {
    const lv = this.lv; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(this.f, ox - sc / 2, oy - sc / 2, lv.W * sc, lv.H * sc); // tile values sit on grid points
    g.drawImage(this.c, ox, oy, lv.W * sc, lv.H * sc);
  },

  // everything worth steering to that you know about
  marks() {
    const out = G.shards.filter((s) => s.known).map((s) => ({ x: s.x, y: s.y, col: '150,255,240', kind: 'shard' }));
    for (const m of Goals.marks()) out.push({ ...m, kind: 'goal' });
    const rf = G.rift;
    if (rf && rf.known) out.push({ x: rf.x, y: rf.y, col: rf.open ? (rf.final ? '255,217,140' : '190,140,255') : '128,122,185', kind: 'rift', open: rf.open });
    return out;
  },
  mark(g, m, x, y, u, dim) {
    g.globalAlpha = dim ? 0.55 : 1; g.fillStyle = g.strokeStyle = `rgb(${m.col})`; g.lineWidth = Math.max(1, u * 0.4);
    g.beginPath();
    if (m.kind === 'shard') { g.moveTo(x, y - u * 1.3); g.lineTo(x + u, y); g.lineTo(x, y + u * 1.3); g.lineTo(x - u, y); g.closePath(); g.fill(); }
    else if (m.kind === 'rift') { g.arc(x, y, u * 1.2, 0, TAU); if (m.open) g.fill(); g.stroke(); if (m.open) { g.globalAlpha *= 0.5 + Math.sin(G.time * 5) * 0.3; g.beginPath(); g.arc(x, y, u * 2.3, 0, TAU); g.stroke(); } }
    else { g.arc(x, y, u, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  },
  you(g, x, y, a, u) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.shadowColor = 'rgba(170,240,255,0.9)'; g.shadowBlur = u * 3;
    g.beginPath(); g.moveTo(u * 1.8, 0); g.lineTo(-u * 1.1, -u * 1.15); g.lineTo(-u * 0.5, 0); g.lineTo(-u * 1.1, u * 1.15); g.closePath(); g.fill(); g.restore();
  },
  size(cv) {
    const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w / d, h / d);
    return [g, w / d, h / d];
  },

  toggle(on = !this.open) {
    if (on === this.open) return;
    this.open = on; if (on) { this.t = 0; this.fresh = true; }
    if (G.state === 'play') Sound.uiClick && Sound.uiClick();
  },

  // called every drawn frame while diving
  tick(dt) {
    const box = this.box || (this.box = document.getElementById('map')), big = this.big || (this.big = document.getElementById('chart'));
    const lv = G.level, p = G.player, live = !!(lv && p && !p.dead && !(G.finaleT > 0) && (G.state === 'play' || G.state === 'pause'));
    if (!live || G.state !== 'play') this.open = false;
    const small = live && G.settings.map && !this.open;
    box.classList.toggle('on', !!small); big.classList.toggle('on', this.open);
    if (!small && !this.open) return;
    this.t -= dt; this.layer(lv, G.depthCfg.wall);
    if (this.open) this.drawBig(big.querySelector('canvas'), lv, p, dt); else this.drawSmall(box, lv, p, dt);
  },

  drawSmall(box, lv, p, dt) {
    const cv = box.firstElementChild, [g, w, h] = this.size(cv), sc = w / 88; // 88 tiles across
    const put = (c, span, total) => (total * sc <= span ? (span - total * sc) / 2 : clamp(span / 2 - c * sc, span - total * sc, 0));
    const ox = put(p.x / lv.S, w, lv.W - 1), oy = put(p.y / lv.S, h, lv.H - 1), at = (o) => [ox + (o.x / lv.S) * sc, oy + (o.y / lv.S) * sc];
    this.rock(g, ox, oy, sc);
    for (const m of this.marks()) { // beyond the frame: held at its edge, dimmer
      const [x, y] = at(m), cx = clamp(x, 7, w - 7), cy = clamp(y, 7, h - 7);
      this.mark(g, m, cx, cy, 2.6, cx !== x || cy !== y);
    }
    const [x, y] = at(p); this.you(g, x, y, p.facing, 3.4);
    // step aside for anything you can see behind it
    const r = box.getBoundingClientRect(), z = G.zoom * (G.zoomMul || 1), M = 24;
    const under = (o) => { const sx = (o.x - G.cam.x) * z + G.w / 2, sy = (o.y - G.cam.y) * z + G.h / 2; return sx > r.left - M && sx < r.right + M && sy > r.top - M && sy < r.bottom + M; };
    const hide = under(p) || G.enemies.some((e) => e.reveal > 0.15 && under(e)) || this.marks().some(under);
    this.fade += ((hide ? 0.22 : 1) - this.fade) * Math.min(1, dt * 9);
    box.style.opacity = this.fade.toFixed(2);
  },

  // framed on the part you know, and easing outward as you learn more
  drawBig(cv, lv, p, dt) {
    const [g, w, h] = this.size(cv), S = lv.S, marks = this.marks();
    let [x0, y0, x1, y1] = this.box0 || [lv.W, lv.H, 0, 0];
    for (const m of [p, ...marks]) { x0 = Math.min(x0, m.x / S); y0 = Math.min(y0, m.y / S); x1 = Math.max(x1, m.x / S); y1 = Math.max(y1, m.y / S); }
    const want = [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(w / Math.max(72, x1 - x0 + 8), h / (y1 - y0 + 8))];
    this.view = this.view && !this.fresh ? this.view.map((v, i) => v + (want[i] - v) * Math.min(1, dt * 6)) : want; this.fresh = false;
    const [cx, cy, sc] = this.view, ox = w / 2 - cx * sc, oy = h / 2 - cy * sc, at = (x, y) => [ox + (x / lv.S) * sc, oy + (y / lv.S) * sc];
    this.rock(g, ox, oy, sc);
    const st = lv.startTile, [ex, ey] = at((st % lv.W) * lv.S, Math.floor(st / lv.W) * lv.S);
    g.strokeStyle = 'rgba(160,235,255,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(ex, ey, 5, 0, TAU); g.stroke();
    for (const m of marks) this.mark(g, m, ...at(m.x, m.y), 5, false);
    const [x, y] = at(p.x, p.y);
    g.strokeStyle = `rgba(255,255,255,${0.35 + Math.sin(G.time * 4) * 0.2})`; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.stroke();
    this.you(g, x, y, p.facing, 5.5);
    const name = `Depth ${G.run.depth} · ${G.depthCfg.name}`; if (this.named !== name) { this.named = name; document.getElementById('chart-name').textContent = name; }
  },
};
