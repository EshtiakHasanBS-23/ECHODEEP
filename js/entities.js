'use strict';
// ── Sonar ping: raycast wavefront that hugs the cave ────────────────────
class Ping {
  constructor(level, x, y, R, o = {}) {
    this.x = x; this.y = y; this.R = R;
    this.t = 0; this.front = 0; this.prev = 0;
    this.speed = o.speed || 760;
    this.color = o.color || '130,235,255';
    this.intensity = o.intensity ?? 1;
    this.visible = o.visible !== false;
    this.revealEnts = o.revealEnts !== false;
    this.width = o.width || 2;
    const N = (this.N = o.rays || clamp(Math.floor(R * 0.75), 64, 900));
    this.hit = new Float32Array(N);
    this.tile = new Int32Array(N);
    this.applied = new Uint8Array(N);
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU;
      this.hit[k] = level.raycast(x, y, Math.cos(a), Math.sin(a), R);
      this.tile[k] = level.lastTile;
    }
    this.done = false;
    this.sparks = o.sparks || null; this.sparkCol = o.sparkCol || '200,240,255';
  }
  update(dt, level) {
    this.prev = this.front;
    this.t += dt;
    this.front = this.t * this.speed;
    const { N, hit, tile, applied, front, R } = this;
    for (let k = 0; k < N; k++) {
      if (!applied[k] && hit[k] <= front) {
        applied[k] = 1;
        if (tile[k] >= 0) {
          level.revealTile(tile[k], this.intensity * (1 - 0.35 * (hit[k] / R)));
          // sparks where the wavefront slams into rock
          if (this.sparks && Math.random() < 0.12) {
            const a = (k / N) * TAU, d = hit[k] - 3;
            const sx = this.x + Math.cos(a) * d, sy = this.y + Math.sin(a) * d;
            this.sparks.add(sx, sy, -Math.cos(a) * rnd(20, 70) + rnd(-20, 20), -Math.sin(a) * rnd(20, 70) + rnd(-20, 20), rnd(0.4, 0.9), rnd(1.2, 2.2), this.sparkCol, { drag: 3 });
          }
        }
      }
    }
    if (front >= R + 30) this.done = true;
  }
  // was point (x,y) swept by the wavefront this frame (and in line of sight)?
  sweeps(x, y, pad = 0) {
    const dx = x - this.x, dy = y - this.y;
    const d = Math.hypot(dx, dy);
    if (d > this.front + pad || d < this.prev - 40 - pad || d > this.R + pad) return false;
    const k = Math.round((((Math.atan2(dy, dx) + TAU) % TAU) / TAU) * this.N) % this.N;
    return d <= this.hit[k] + 18 + pad;
  }
  draw(ctx) {
    if (!this.visible) return;
    const p = this.front / this.R;
    const a = this.intensity * Math.pow(1 - clamp(p, 0, 1), 1.3);
    if (a <= 0.01) return;
    const { N, hit, front, x, y } = this;
    ctx.beginPath();
    let pen = false;
    for (let k = 0; k <= N; k++) {
      const kk = k % N;
      if (hit[kk] < front - 6) { pen = false; continue; }
      const ang = (kk / N) * TAU;
      const r = Math.min(front, hit[kk]);
      const px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r;
      if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; }
    }
    ctx.strokeStyle = `rgba(${this.color},${a * 0.25})`;
    ctx.lineWidth = this.width * 5;
    ctx.stroke();
    ctx.strokeStyle = `rgba(${this.color},${a})`;
    ctx.lineWidth = this.width;
    ctx.stroke();
  }
}

// ── Particles ────────────────────────────────────────────────────────────
class Particles {
  constructor() { this.list = []; }
  add(x, y, vx, vy, life, size, color, o = {}) {
    if (this.list.length > 1400) return;
    this.list.push({ x, y, vx, vy, life, max: life, size, color, drag: o.drag ?? 2, grav: o.grav || 0, glow: o.glow ?? true, ring: o.ring || false });
  }
  burst(x, y, n, speed, life, size, color, o) {
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU), s = rnd(0.2, 1) * speed;
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s, life * rnd(0.6, 1.2), size * rnd(0.6, 1.3), color, o);
    }
  }
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const f = Math.exp(-p.drag * dt);
      p.vx *= f; p.vy *= f; p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  draw(ctx, view) {
    for (const p of this.list) {
      if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
      const t = p.life / p.max;
      if (p.ring) {
        ctx.globalAlpha = t * 0.5;
        ctx.strokeStyle = `rgb(${p.color})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.4 - t * 0.4), 0, TAU); ctx.stroke();
      } else Glow.draw(ctx, p.color, p.x, p.y, p.size * (0.5 + t * 0.5) * 3, t);
    }
    ctx.globalAlpha = 1;
  }
}

// ── Player: a small bioluminescent "echo-sprite" ─────────────────────────
class Player {
  constructor(x, y, stats) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = 9; this.stats = stats;
    this.hp = stats.maxHp; this.inv = 0; this.facing = 0;
    this.dashT = 0; this.dashCd = 0; this.pingCd = 0;
    this.charging = false; this.chargeT = 0; this.lastChargeTick = 0;
    this.trail = [];
    for (let i = 0; i < 10; i++) this.trail.push({ x, y });
    this.dead = false; this.t = 0; this.glowTimer = 0; this.speedNow = 0;
    this.stunHit = 0;
  }
}

// ── Drifter: luminous jellyfish. Slow, always faintly visible, stings. ───
class Drifter {
  constructor(x, y) {
    this.type = 'drifter';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = 14;
    this.a = rnd(TAU); this.t = rnd(10); this.reveal = 0; this.stun = 0;
    this.hue = pick(['255,120,220', '200,140,255', '255,150,170']);
  }
  update(dt, G) {
    this.t += dt;
    if (this.stun > 0) { this.stun -= dt; this.vx *= 0.9; this.vy *= 0.9; }
    else {
      this.a += (Math.sin(this.t * 0.7) * 0.6 + rnd(-0.5, 0.5)) * dt;
      const pulse = Math.max(0, Math.sin(this.t * 2.2));
      const sp = 18 + pulse * 30;
      this.vx = lerp(this.vx, Math.cos(this.a) * sp, dt * 2);
      this.vy = lerp(this.vy, Math.sin(this.a) * sp, dt * 2);
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (G.level.collide(this, this.r, 1)) this.a = Math.atan2(this.vy, this.vx);
  }
  draw(ctx, G) {
    const base = 0.22 + Math.sin(this.t * 2.2) * 0.06;
    const a = Math.max(base, this.reveal);
    const pulse = Math.max(0, Math.sin(this.t * 2.2));
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, this.hue, this.x, this.y, 40 + pulse * 8, a * 0.6);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    // bell: translucent dome, brighter at the crown, frilled rim
    const w = this.r * (1 + pulse * 0.15), h = this.r * (0.9 - pulse * 0.1), x = this.x, y = this.y;
    // long trailing tentacles first (behind the bell)
    ctx.strokeStyle = `rgba(${this.hue},0.45)`; ctx.lineWidth = 0.8;
    for (let k = 0; k < 7; k++) {
      const ox = x - w * 0.85 + (k / 6) * w * 1.7;
      ctx.beginPath(); ctx.moveTo(ox, y + 1);
      for (let s = 1; s <= 8; s++) ctx.lineTo(ox + Math.sin(this.t * 2.6 + k * 1.3 + s * 0.7) * 2.5 * (s / 8) * 2 - this.vx * 0.05 * s, y + s * 5.5);
      ctx.stroke();
    }
    // frilly oral arms
    ctx.strokeStyle = `rgba(${this.hue},0.8)`; ctx.lineWidth = 2;
    for (const sg of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(x + sg * 2, y + 1);
      for (let s = 1; s <= 6; s++) ctx.lineTo(x + sg * (2 + Math.sin(this.t * 3 + s * 0.9 + sg) * 3) - this.vx * 0.03 * s, y + s * 3.6);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(x, y - h * 0.6, 1, x, y - h * 0.2, w * 1.2);
    g.addColorStop(0, `rgba(255,255,255,0.55)`); g.addColorStop(0.35, `rgba(${this.hue},0.35)`); g.addColorStop(1, `rgba(${this.hue},0.08)`);
    ctx.fillStyle = g; ctx.strokeStyle = `rgba(${this.hue},0.9)`; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, Math.PI, TAU);
    // scalloped rim
    for (let k = 8; k >= 0; k--) { const rx = x - w + (k / 8) * w * 2; ctx.quadraticCurveTo(rx + w / 8, y + 3 + pulse * 1.5, rx, y); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // four inner lobes glowing through the bell
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(${this.hue},${0.35 + pulse * 0.3})`; ctx.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) { const ax = x + (k - 1.5) * w * 0.32; ctx.beginPath(); ctx.ellipse(ax, y - h * 0.35, w * 0.12, h * 0.22, 0, 0, TAU); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

// ── Lurker: abyssal anglerfish. Hunts by sound. Lure mimics a shard. ────
class Lurker {
  constructor(x, y, depth) {
    this.type = 'lurker';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = 17;
    this.homeX = x; this.homeY = y;
    this.facing = rnd(TAU); this.t = rnd(10);
    this.state = 'idle'; this.timer = 0; this.field = null;
    this.tx = x; this.ty = y; this.reveal = 0; this.stun = 0;
    this.speedMul = (depth <= 2 ? 0.82 + (depth - 1) * 0.08 : 1 + Math.min(depth, 10) * 0.045) * predMul(); // gentler early depths
    this.jaw = 0; this.alert = 0;
  }
  lure() {
    const sway = Math.sin(this.t * 1.7) * 5;
    return [this.x + Math.cos(this.facing) * 30 + Math.cos(this.facing + 1.57) * sway,
            this.y + Math.sin(this.facing) * 30 + Math.sin(this.facing + 1.57) * sway - 8];
  }
  hear(x, y, loudness, G, kind) {
    if (this.stun > 0) return;
    const d = dist(this.x, this.y, x, y);
    if (d > loudness) return;
    if (this.state === 'hunt') return;
    const wasIdle = this.state === 'idle';
    this.state = 'investigate';
    this.tx = x; this.ty = y; this.timer = 0;
    this.field = G.level.flow(x, y);
    this.alert = 1;
    if (wasIdle) {
      const [pan, v] = G.spatial(this.x, this.y, 1400);
      Sound.growl(pan, v * 0.9);
      if (kind !== 'flare') G.hint('heard', 'Something heard that. A growl answers from the dark…');
    }
  }
  update(dt, G) {
    this.t += dt;
    this.alert = Math.max(0, this.alert - dt * 0.4);
    const p = G.player;
    const lv = G.level;
    const dP = dist(this.x, this.y, p.x, p.y);
    if (this.stun > 0) {
      this.stun -= dt;
      this.vx *= Math.exp(-dt * 3); this.vy *= Math.exp(-dt * 3);
      this.x += this.vx * dt; this.y += this.vy * dt;
      lv.collide(this, this.r, 0.3);
      return;
    }
    // senses: close range "feel", or sight of player within glow
    const sense = 150 * (p.speedNow > 140 ? 1.35 : 1) * (p.hidden ? 0.6 : 1);
    if (!p.dead && this.state !== 'hunt' && this.state !== 'retreat' && dP < (p.shed > 0 ? 45 : sense) && lv.los(this.x, this.y, p.x, p.y)) {
      this.state = 'hunt'; this.timer = 0; this.field = null;
      const [pan, v] = G.spatial(this.x, this.y, 1200);
      Sound.screech(pan, v);
      this.reveal = Math.max(this.reveal, 0.8);
      G.hint('hunted', 'It has your scent! DASH (Shift) away — or stun it with a big ping up close.');
    }
    let tx = this.x, ty = this.y, sp = 0;
    switch (this.state) {
      case 'idle': {
        tx = this.homeX + Math.cos(this.t * 0.3) * 40; ty = this.homeY + Math.sin(this.t * 0.4) * 30;
        sp = 30;
        break;
      }
      case 'investigate': {
        this.timer += dt;
        sp = 125 * this.speedMul;
        if (dist(this.x, this.y, this.tx, this.ty) < 50 || this.timer > 12) { this.state = 'search'; this.timer = 0; }
        break;
      }
      case 'search': {
        this.timer += dt;
        tx = this.tx + Math.cos(this.t * 1.4) * 70; ty = this.ty + Math.sin(this.t * 1.4) * 70;
        sp = 70;
        if (this.timer > 4) { this.state = 'idle'; this.homeX = this.x; this.homeY = this.y; }
        break;
      }
      case 'hunt': {
        this.timer += dt;
        const see = dP < 420 && lv.los(this.x, this.y, p.x, p.y);
        if (see) { this.tx = p.x; this.ty = p.y; this.lost = 0; }
        else this.lost = (this.lost || 0) + dt;
        sp = (see ? 190 : 140) * this.speedMul;
        if (this.lost > 2.2 || p.dead) { this.state = 'search'; this.timer = 0; this.atk = null; }
        // telegraphed strike: wind-up → lunge → recover
        if (!this.atk && see && dP < 165 && (this.atkCd || 0) <= 0) {
          this.atk = 'wind'; this.atkT = 0.5;
          const [pan, v] = G.spatial(this.x, this.y, 900); Sound.screech(pan, v);
          this.reveal = 1;
          G.hint('lunge', 'It is winding up to LUNGE — dash sideways at the last moment!');
        }
        if (!see && (!this.field || this.timer % 0.6 < dt)) this.field = lv.flow(this.tx, this.ty);
        break;
      }
      case 'retreat': {
        this.timer += dt;
        tx = this.x + (this.x - p.x); ty = this.y + (this.y - p.y);
        sp = 120;
        if (this.timer > 1.6) { this.state = 'search'; this.tx = this.x; this.ty = this.y; this.timer = 0; }
        break;
      }
    }
    let dx, dy;
    const direct = this.state === 'hunt' && lv.los(this.x, this.y, this.tx, this.ty);
    if ((this.state === 'investigate' || (this.state === 'hunt' && !direct)) && this.field) {
      [dx, dy] = lv.flowDir(this.field, this.x, this.y);
    } else {
      if (this.state === 'hunt') { tx = this.tx; ty = this.ty; }
      dx = tx - this.x; dy = ty - this.y;
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      if (l < 6) sp = 0;
    }
    this.atkCd = Math.max(0, (this.atkCd || 0) - dt);
    if (this.atk && this.state === 'hunt') {
      this.atkT -= dt;
      if (this.atk === 'wind') {
        // brace and aim (slowly tracks the player)
        const ax = p.x - this.x, ay = p.y - this.y;
        this.facing += angDiff(this.facing, Math.atan2(ay, ax)) * Math.min(1, dt * 6);
        this.vx *= Math.exp(-dt * 8); this.vy *= Math.exp(-dt * 8);
        this.reveal = 1;
        if (this.atkT <= 0) {
          this.atk = 'lunge'; this.atkT = 0.32; this.nearMiss = true;
          this.vx = Math.cos(this.facing) * 560 * this.speedMul; this.vy = Math.sin(this.facing) * 560 * this.speedMul;
          G.fx.burst(this.x, this.y, 10, 90, 0.5, 2.5, '255,120,80');
        }
      } else if (this.atk === 'lunge') {
        this.reveal = 1;
        if (this.atkT <= 0) {
          this.atk = 'recover'; this.atkT = 0.8;
          // a lunge that passed close but missed → close call!
          if (this.nearMiss && dP < 80 && !p.dead && p.inv <= 0.3) G.closeCall(this);
        }
      } else if (this.atkT <= 0) { this.atk = null; this.atkCd = 0.6; }
      else { this.vx *= Math.exp(-dt * 4); this.vy *= Math.exp(-dt * 4); }
      this.x += this.vx * dt; this.y += this.vy * dt;
      lv.collide(this, this.r, 0.1);
      this.jaw = lerp(this.jaw, this.atk === 'wind' ? 1.6 : this.atk === 'lunge' ? 1.3 : 0.6, dt * 10);
      return;
    }
    if (this.state !== 'hunt') this.atk = null;
    const k = this.state === 'hunt' ? 4 : 2.2;
    this.vx = lerp(this.vx, dx * sp, Math.min(1, dt * k));
    this.vy = lerp(this.vy, dy * sp, Math.min(1, dt * k));
    this.x += this.vx * dt; this.y += this.vy * dt;
    lv.collide(this, this.r, 0.1);
    const sp2 = Math.hypot(this.vx, this.vy);
    if (sp2 > 8) this.facing += angDiff(this.facing, Math.atan2(this.vy, this.vx)) * Math.min(1, dt * 5);
    this.jaw = lerp(this.jaw, this.state === 'hunt' ? 1 : 0.15, dt * 4);
  }
  // Anglerfish body in local space (+x = snout). Flexes with the swim, shaded by its own
  // lure, flank photophores, spined dorsal, beating pectoral fin, filled teeth, glinting eye.
  drawBody(ctx, col, hunting) {
    const t = this.t, sw = this.state === 'hunt' || this.atk === 'lunge' ? 9 : 5;
    const jaw = this.jaw;
    const bend = (x) => (x < 4 ? Math.sin(t * sw - x * 0.11) * (4 - x) * 0.09 : 0); // only the rear flexes
    const P = (x, y) => [x, y + bend(x)];
    const stun = this.stun > 0;
    // outline: upper jaw → back → tail root → belly → lower jaw
    const top = [[20, -5 - jaw * 7], [14, -16], [2, -20], [-12, -16], [-24, -8], [-31, -2]];
    const bot = [[-31, 2], [-24, 9], [-10, 16], [6, 18], [16, 9 + jaw * 3], [20, 6 + jaw * 8]];
    const path = () => {
      ctx.beginPath();
      let [x0, y0] = P(...top[0]); ctx.moveTo(x0, y0);
      for (let i = 1; i < top.length; i++) { const [ax, ay] = P(...top[i - 1]), [bx, by] = P(...top[i]); ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2); }
      const [tx, ty] = P(-31, 0); ctx.lineTo(tx, ty);
      for (let i = 0; i < bot.length; i++) { const [bx, by] = P(...bot[i]); if (i) { const [ax, ay] = P(...bot[i - 1]); ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2); } else ctx.lineTo(bx, by); }
      const [ex, ey] = P(...bot[bot.length - 1]); ctx.lineTo(ex, ey);
      // open mouth: back into the throat
      ctx.lineTo(8, 1 + jaw * 2); ctx.closePath();
    };
    // tail fin (behind the body)
    const [rx, ry] = P(-30, 0), tw = Math.sin(t * sw - 3.4) * 7;
    const tg = ctx.createLinearGradient(rx, 0, rx - 18, 0);
    tg.addColorStop(0, stun ? 'rgba(60,80,120,0.9)' : 'rgba(90,20,24,0.9)'); tg.addColorStop(1, `rgba(${col},0.15)`);
    ctx.fillStyle = tg; ctx.strokeStyle = `rgba(${col},0.7)`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(rx, ry - 3); ctx.quadraticCurveTo(rx - 10, ry - 8 + tw * 0.5, rx - 19, ry - 14 + tw);
    ctx.quadraticCurveTo(rx - 12, ry + tw * 0.3, rx - 19, ry + 14 + tw); ctx.quadraticCurveTo(rx - 10, ry + 8 + tw * 0.5, rx, ry + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    // dorsal spines
    ctx.strokeStyle = `rgba(${col},0.65)`; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = -2 - i * 5, [bx, by] = P(x, -18 + i * 0.6), wv = Math.sin(t * 3 + i) * 1.5;
      ctx.moveTo(bx, by); ctx.lineTo(bx - 4, by - 7 - (i === 0 ? 3 : 0) + wv);
    }
    ctx.stroke();
    // body: dark flesh, lit from the front-top by the lure, cold rim from below
    path();
    const g = ctx.createRadialGradient(10, -16, 2, -2, 0, 38);
    if (stun) { g.addColorStop(0, 'rgba(140,180,240,0.95)'); g.addColorStop(0.45, 'rgba(40,60,100,0.95)'); g.addColorStop(1, 'rgba(10,16,34,0.95)'); }
    else { g.addColorStop(0, hunting ? 'rgba(255,120,80,0.95)' : 'rgba(230,140,90,0.95)'); g.addColorStop(0.4, 'rgba(110,26,30,0.95)'); g.addColorStop(1, 'rgba(26,6,12,0.96)'); }
    ctx.fillStyle = g; ctx.fill();
    // mottled skin: a few soft darker blotches
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const [bx, by, br] of [[-6, -6, 5], [-16, 3, 4], [4, 8, 4], [-22, -3, 3]]) { const [px, py] = P(bx, by); ctx.beginPath(); ctx.arc(px, py, br, 0, TAU); ctx.fill(); }
    // inner throat glow when the jaw opens
    if (jaw > 0.05) { const tgx = ctx.createRadialGradient(14, 1, 0, 14, 1, 14); tgx.addColorStop(0, `rgba(255,90,50,${0.7 * jaw})`); tgx.addColorStop(1, 'rgba(255,90,50,0)'); ctx.fillStyle = tgx; ctx.fillRect(0, -14, 24, 28); }
    ctx.restore();
    path(); ctx.strokeStyle = `rgba(${col},0.95)`; ctx.lineWidth = 1.6; ctx.stroke();
    // pectoral fin, beating
    const fb = Math.sin(t * sw * 0.9) * 0.5;
    ctx.save(); ctx.translate(2, 9 + bend(2)); ctx.rotate(0.5 + fb);
    ctx.fillStyle = `rgba(${col},0.22)`; ctx.strokeStyle = `rgba(${col},0.7)`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6, 9, -14, 7); ctx.quadraticCurveTo(-8, 2, 0, 0); ctx.fill(); ctx.stroke();
    ctx.restore();
    // photophores along the flank, pulsing in a travelling wave
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = 6 - i * 5.5, [px, py] = P(x, 11 - i * 0.6), pulse = 0.5 + 0.5 * Math.sin(t * 4 - i * 0.9);
      ctx.fillStyle = stun ? `rgba(160,210,255,${0.35 + pulse * 0.5})` : `rgba(255,170,90,${0.3 + pulse * 0.55})`;
      ctx.beginPath(); ctx.arc(px, py, 1.1 + pulse * 0.6, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // teeth: filled needles
    ctx.fillStyle = stun ? 'rgba(210,230,255,0.9)' : 'rgba(255,236,220,0.92)';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const tx = 18 - i * 3.6, up = -4 - jaw * 6 + i * 0.4, dn = 4 + jaw * 7 - i * 0.3, L = 4.5 - i * 0.4;
      ctx.moveTo(tx - 1, up); ctx.lineTo(tx + 1, up); ctx.lineTo(tx - 0.6, up + L);
      ctx.moveTo(tx - 1, dn); ctx.lineTo(tx + 1, dn); ctx.lineTo(tx - 0.6, dn - L);
    }
    ctx.fill();
    // eye: dark socket, glowing iris, white glint
    ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.beginPath(); ctx.arc(7, -9, 4.2, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = stun ? 'rgba(150,200,255,0.9)' : hunting ? 'rgba(255,70,40,1)' : 'rgba(255,190,90,0.95)';
    ctx.beginPath(); ctx.arc(7.4, -9, 2.6, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(8.3, -10, 0.9, 0, TAU); ctx.fill();
  }

  draw(ctx, G) {
    const [lx, ly] = this.lure();
    const hunting = this.state === 'hunt';
    const lureCol = hunting ? '255,90,40' : '255,200,110';
    if (this.atk === 'wind') {
      ctx.globalCompositeOperation = 'lighter';
      const w = 1 - Math.max(0, this.atkT) / 0.5;
      Glow.draw(ctx, '255,60,40', this.x, this.y, 50 + w * 40, 0.25 + w * 0.35 + Math.sin(this.t * 40) * 0.1);
      ctx.globalCompositeOperation = 'source-over';
      // aim line
      ctx.globalAlpha = 0.25 + w * 0.4;
      ctx.strokeStyle = 'rgba(255,90,60,0.9)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + Math.cos(this.facing) * 180, this.y + Math.sin(this.facing) * 180); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    const flick = hunting ? 0.6 + Math.random() * 0.4 : 0.8 + Math.sin(this.t * 2.3) * 0.2;
    const a = this.reveal;
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, lureCol, lx, ly, 34, 0.75 * flick);
    Glow.draw(ctx, '255,250,230', lx, ly, 7, flick);
    ctx.globalCompositeOperation = 'source-over';
    if (a > 0.02) {
      ctx.save();
      ctx.translate(this.x, this.y); ctx.rotate(this.facing);
      if (Math.cos(this.facing) < 0) ctx.scale(1, -1); // stay dorsal-side up when swimming left
      ctx.globalAlpha = a;
      const col = this.stun > 0 ? '160,200,255' : '255,80,60';
      // dark halo separates the silhouette from warm-coloured walls
      const sh = ctx.createRadialGradient(-6, 0, 4, -6, 0, 42);
      sh.addColorStop(0, 'rgba(0,0,0,0.8)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.ellipse(-6, 0, 44, 32, 0, 0, TAU); ctx.fill();
      this.drawBody(ctx, col, hunting);
      // stalk
      ctx.strokeStyle = `rgba(${col},0.6)`; ctx.lineWidth = 1;
      ctx.restore();
      ctx.globalAlpha = a * 0.6;
      ctx.strokeStyle = `rgba(255,140,90,0.7)`;
      ctx.beginPath();
      const hx = this.x + Math.cos(this.facing) * 4, hy = this.y + Math.sin(this.facing) * 4 - 14;
      ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + Math.cos(this.facing) * 20, hy - 14, lx, ly); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (this.alert > 0.05 && this.state !== 'idle') {
      // "!" sound-alert marker above its lure
      ctx.globalAlpha = Math.min(1, this.alert) * 0.9;
      ctx.fillStyle = hunting ? '#ff5a3c' : '#ffc46e';
      ctx.font = 'bold 16px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(hunting ? '!!' : '?', lx, ly - 18);
      ctx.globalAlpha = 1;
    }
  }
}

// ── Eel: ribbon predator, blind but feels fast movement nearby ─────────
class Eel {
  constructor(x, y, G) {
    this.type = 'eel';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = 10;
    this.body = [];
    for (let i = 0; i < 16; i++) this.body.push({ x, y });
    this.t = rnd(10); this.reveal = 0; this.stun = 0;
    this.state = 'patrol'; this.timer = 0; this.field = null; this.wp = null;
    this.newWaypoint(G);
  }
  newWaypoint(G) {
    const lv = G.level;
    for (let i = 0; i < 40; i++) {
      const a = rnd(TAU), d = rnd(200, 600);
      const x = this.x + Math.cos(a) * d, y = this.y + Math.sin(a) * d;
      const [ti, tj] = lv.tileOf(x, y);
      if (!lv.solidAt(ti, tj) && lv.clearance(ti, tj, 1)) { this.wp = [x, y]; this.field = lv.flow(x, y); return; }
    }
    this.wp = [this.x, this.y]; this.field = null;
  }
  update(dt, G) {
    this.t += dt;
    const p = G.player, lv = G.level;
    const dP = dist(this.x, this.y, p.x, p.y);
    if (this.stun > 0) {
      this.stun -= dt; this.vx *= 0.92; this.vy *= 0.92;
    } else {
      this.calm = Math.max(0, (this.calm || 0) - dt);
      if (this.state === 'coil') {
        // rattling wind-up: freeze and listen. Slow down and it loses you.
        this.timer += dt;
        this.vx *= Math.exp(-dt * 6); this.vy *= Math.exp(-dt * 6);
        this.reveal = Math.max(this.reveal, 0.8);
        if (p.speedNow < 90 || p.dead) {
          if (this.timer > 0.15) { this.state = 'patrol'; this.calm = 2.2; this.timer = 0; G.eelCalmed = (G.eelCalmed || 0) + 1; G.hint('eelcalm', 'It lost you. Stillness is safety around eels.'); }
        } else if (this.timer > 0.65) {
          this.state = 'strike'; this.timer = 0;
          const [pan, v] = G.spatial(this.x, this.y, 1000); Sound.screech(pan, v * 0.7);
        }
      } else if (this.state === 'patrol') {
        if (!p.dead && this.calm <= 0 && dP < 300 && p.speedNow > 150 && lv.los(this.x, this.y, p.x, p.y)) {
          this.state = 'coil'; this.timer = 0;
          const [pan, v] = G.spatial(this.x, this.y, 1000); Sound.hiss(pan, v);
          G.hint('eel', 'A rattle! An eel felt you move. SLOW DOWN (release the keys) before it strikes.');
        }
        let dx, dy;
        if (this.field) [dx, dy] = lv.flowDir(this.field, this.x, this.y);
        else { dx = Math.cos(this.t); dy = Math.sin(this.t); }
        const sp = 95 * predMul();
        this.vx = lerp(this.vx, dx * sp, dt * 2.5); this.vy = lerp(this.vy, dy * sp, dt * 2.5);
        if (!this.wp || dist(this.x, this.y, this.wp[0], this.wp[1]) < 40 || (this.timer += dt) > 9) { this.timer = 0; this.newWaypoint(G); }
      } else {
        this.timer += dt;
        const dx = (p.x - this.x) / (dP || 1), dy = (p.y - this.y) / (dP || 1);
        this.vx = lerp(this.vx, dx * 330 * predMul(), dt * 3); this.vy = lerp(this.vy, dy * 330 * predMul(), dt * 3);
        if (this.timer > 1.8) { this.state = 'patrol'; this.timer = 0; this.newWaypoint(G); }
      }
    }
    // sinuous wiggle perpendicular to motion
    const sp = Math.hypot(this.vx, this.vy) || 1;
    const wig = Math.sin(this.t * 9) * 40 * (sp / 200);
    this.x += (this.vx + (-this.vy / sp) * wig) * dt;
    this.y += (this.vy + (this.vx / sp) * wig) * dt;
    lv.collide(this, this.r, 0.2);
    // body chain
    this.body[0].x = this.x; this.body[0].y = this.y;
    for (let i = 1; i < this.body.length; i++) {
      const a = this.body[i - 1], b = this.body[i];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const seg = 7;
      b.x = a.x + (dx / d) * seg; b.y = a.y + (dy / d) * seg;
    }
  }
  draw(ctx) {
    const a = this.reveal;
    // eyes always faintly visible
    const h = this.body[0], n = this.body[1];
    const ang = Math.atan2(h.y - n.y, h.x - n.x);
    const eyeA = 0.35 + Math.sin(this.t * 3) * 0.15 + (this.state === 'strike' ? 0.5 : this.state === 'coil' ? 0.4 + Math.random() * 0.4 : 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) {
      const ex = h.x + Math.cos(ang + s * 0.6) * 6, ey = h.y + Math.sin(ang + s * 0.6) * 6;
      Glow.draw(ctx, '140,255,160', ex, ey, 7, eyeA);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (this.state === 'coil') {
      ctx.globalCompositeOperation = 'lighter';
      Glow.draw(ctx, '140,255,160', h.x, h.y, 40 + Math.random() * 10, 0.35);
      ctx.globalCompositeOperation = 'source-over';
      for (const b of this.body) { b.x += rnd(-1.5, 1.5); b.y += rnd(-1.5, 1.5); }
    }
    if (a < 0.02) return;
    ctx.globalAlpha = a;
    // tapered ribbon: offset the spine along its normals, thick behind the head, thin at the tail
    const B = this.body, nb = B.length, L = [], R = [], coil = this.state === 'coil' || this.state === 'strike';
    for (let i = 0; i < nb; i++) {
      const p0 = B[Math.max(0, i - 1)], p1 = B[Math.min(nb - 1, i + 1)];
      const an = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI / 2, u = i / (nb - 1);
      const w = (i === 0 ? 2 : i === 1 ? 5.5 : 7.5 * Math.pow(1 - u, 0.7) + 1) * (coil ? 1.15 : 1);
      L.push([B[i].x + Math.cos(an) * w, B[i].y + Math.sin(an) * w, an]); R.push([B[i].x - Math.cos(an) * w, B[i].y - Math.sin(an) * w]);
    }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < nb; i++) ctx.lineTo(L[i][0], L[i][1]);
    for (let i = nb - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.closePath();
    const g = ctx.createLinearGradient(B[0].x, B[0].y, B[nb - 1].x, B[nb - 1].y);
    g.addColorStop(0, this.stun > 0 ? 'rgba(90,120,160,0.95)' : 'rgba(40,110,60,0.95)'); g.addColorStop(1, 'rgba(8,30,18,0.9)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = this.stun > 0 ? 'rgba(170,210,255,0.9)' : 'rgba(170,255,150,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
    // dorsal fin: a rippling membrane along one side
    ctx.strokeStyle = 'rgba(150,255,170,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 2; i < nb - 1; i++) {
      const [x, y, an] = L[i], f = 3 + Math.sin(this.t * 9 - i * 0.7) * 2;
      if (i === 2) ctx.moveTo(x + Math.cos(an) * f, y + Math.sin(an) * f); else ctx.lineTo(x + Math.cos(an) * f, y + Math.sin(an) * f);
    }
    ctx.stroke();
    // lateral line: glowing dots, brighter as it coils
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 2; i < nb - 1; i += 2) {
      const pul = 0.45 + 0.55 * Math.sin(this.t * 5 - i * 0.6);
      ctx.fillStyle = `rgba(190,255,170,${(coil ? 0.6 : 0.3) + pul * 0.4})`;
      ctx.beginPath(); ctx.arc(B[i].x, B[i].y, 1.3 + (1 - i / nb), 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

// ── Echo shard: what you came down here for ─────────────────────────────
class Shard {
  constructor(x, y) { this.x = x; this.y = y; this.reveal = 0; this.known = false; this.t = rnd(10); this.taken = false; this.callT = rnd(2, 6); }
  draw(ctx) {
    const hc = typeof G !== 'undefined' && G.settings.contrast;
    const a = Math.max(this.reveal, this.known ? (hc ? 0.6 : 0.3) : 0.035);
    const s = 7 + Math.sin(this.t * 3) * 1;
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, '90,255,225', this.x, this.y, 30 + Math.sin(this.t * 3) * 4, a * 0.75);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.t * 0.6);
    ctx.fillStyle = 'rgba(220,255,250,0.9)'; ctx.strokeStyle = 'rgba(120,255,230,1)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -s * 1.4); ctx.lineTo(s * 0.8, 0); ctx.lineTo(0, s * 1.4); ctx.lineTo(-s * 0.8, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

// ── Flare: thrown bio-light. Lights an area and distracts predators. ────
class Flare {
  constructor(x, y, vx, vy) { this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.life = 9; this.t = 0; this.pingT = 0; this.callT = 0; }
}

// ── The Rift: the way down ──────────────────────────────────────────────
class Rift {
  constructor(x, y) { this.x = x; this.y = y; this.open = false; this.reveal = 0; this.known = false; this.t = 0; this.beaconT = 1; this.final = false; }
  draw(ctx) {
    const a = this.open ? 1 : Math.max(this.reveal, this.known ? (typeof G !== 'undefined' && G.settings.contrast ? 0.7 : 0.35) : 0);
    if (a < 0.02) return;
    const col = this.final ? '255,220,140' : this.open ? '190,140,255' : '120,110,170';
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, col, this.x, this.y, 90 + Math.sin(this.t * 2) * 10, a * (this.open ? 0.8 : 0.35));
    ctx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.translate(this.x, this.y);
    ctx.globalAlpha = a;
    ctx.strokeStyle = `rgba(${col},0.9)`;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      const rot = this.t * (this.open ? 1.4 : 0.3) * (k % 2 ? -1 : 1) + k;
      for (let s = 0; s <= 40; s++) {
        const u = s / 40;
        const r = 6 + u * (26 + k * 3);
        const ang = rot + u * 5;
        const px = Math.cos(ang) * r, py = Math.sin(ang) * r * 0.85;
        if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    if (!this.open) {
      // locked: a closed ring of runes
      ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (this.final) {
      ctx.fillStyle = 'rgba(255,240,200,0.95)';
      ctx.beginPath(); ctx.arc(0, 0, 9 + Math.sin(this.t * 4) * 2, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

// ── Glowflora: decorative bioluminescent life that answers your pings ───
// Kelp sways up from floors, coral fans branch, glowcaps hang from ceilings.
// Singing Crystal: a cluster of resonant prisms on the rock. A ping that washes
// over it makes it ring: it re-emits its own echo (revealing the cave around it),
// glows for a while, and every hunter in earshot goes to investigate the crystal
// instead of you. A decoy and a lantern you trigger with sound, but it is loud.
class Crystal {
  constructor(x, y, up, seed, note) {
    this.x = x; this.y = y; this.up = up; this.seed = seed; this.note = note;
    this.ring = 0; this.cd = 0; this.lit = 0; this.mem = 0;
    this.n = 4 + Math.floor(seed * 3);
    this.col = '190,225,255';
  }
  // the point the echo and the glow come from (a little off the rock)
  get cx() { return this.x; }
  get cy() { return this.y - this.up * 12; }
  draw(ctx, time) {
    const a = Math.max(this.lit, this.mem * 0.14, this.ring);
    if (a < 0.02) return;
    const { x, y, up, n } = this, ring = this.ring;
    const shake = ring > 0.4 ? Math.sin(time * 70) * 1.2 * ring : 0;
    // its light sits behind the gems, so they stay readable while they sing
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, '80,150,255', this.cx, this.cy, 26 + ring * 34, Math.max(ring * 0.5, this.lit * 0.25));
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineJoin = 'round';
    for (let k = 0; k < n; k++) {
      const i = k % 2 ? n - 1 - (k >> 1) : k >> 1; // outer gems first, the tall middle one in front
      const f = i / (n - 1) - 0.5, ang = -up * Math.PI / 2 + f * 1.1 + (this.seed - 0.5) * 0.3;
      const L = 13 + ((i * 37 + this.seed * 50) % 13) + (i === (n >> 1) ? 9 : 0), w = 3 + ((i * 13 + this.seed * 31) % 1.4);
      const c = Math.cos(ang), q = Math.sin(ang), bx = x + f * 9 + shake, by = y + up * 2, nx = -q * w, ny = c * w, sx = bx + c * (L - 5), sy = by + q * (L - 5), tx = bx + c * L, ty = by + q * L;
      ctx.globalAlpha = a;
      ctx.fillStyle = ring > 0.02 ? `rgb(${34 + ring * 40 | 0},${62 + ring * 70 | 0},${118 + ring * 90 | 0})` : 'rgb(34,62,118)'; // shaded face
      ctx.beginPath(); ctx.moveTo(bx + nx * 0.8, by + ny * 0.8); ctx.lineTo(sx + nx, sy + ny); ctx.lineTo(tx, ty); ctx.lineTo(sx - nx, sy - ny); ctx.lineTo(bx - nx * 0.8, by - ny * 0.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgb(${92 + ring * 50 | 0},${142 + ring * 55 | 0},${206 + ring * 35 | 0})`; // lit face
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(sx + nx * 0.15, sy + ny * 0.15); ctx.lineTo(tx, ty); ctx.lineTo(sx - nx, sy - ny); ctx.lineTo(bx - nx * 0.8, by - ny * 0.8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `rgb(${this.col})`; ctx.lineWidth = 0.7; ctx.globalAlpha = a * 0.8; // edges catch the light
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(sx + nx * 0.15, sy + ny * 0.15); ctx.lineTo(tx, ty); ctx.lineTo(sx - nx, sy - ny); ctx.moveTo(tx, ty); ctx.lineTo(sx + nx, sy + ny); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 1.1;
    if (ring > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      // song rings rippling out while it hums
      for (let k = 0; k < 3; k++) {
        const ph = (time * 0.9 + k / 3) % 1;
        ctx.globalAlpha = ring * (1 - ph) * 0.35;
        ctx.strokeStyle = `rgb(${this.col})`;
        ctx.beginPath(); ctx.arc(this.cx, this.cy, 14 + ph * 70, 0, TAU); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }
}

// Living rock-dressing is painted in three flat tones (body, lit side, rim) so it reads as solid
// against the glowing wall behind it, instead of as an outline.
const tones = (r, g, b) => ({ body: `rgb(${r * 0.2 | 0},${g * 0.24 | 0},${b * 0.27 | 0})`, side: `rgb(${r * 0.55 | 0},${g * 0.58 | 0},${b * 0.6 | 0})`, rim: `rgb(${r},${g},${b})` });
const FLORA_TONES = {};
const toneOf = (col) => FLORA_TONES[col] || (FLORA_TONES[col] = tones(...col.split(',').map(Number)));
// A ribbon that tapers to a point along pts [[x,y],…]; side -1/1 fills one half of it, 0 the whole.
function ribbon(ctx, pts, w, side) {
  const n = pts.length - 1, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const k = w(i / n), nx = -dy / l * k, ny = dx / l * k, [x, y] = pts[i];
    L.push(side > 0 ? [x, y] : [x + nx, y + ny]); R.push(side < 0 ? [x, y] : [x - nx, y - ny]);
  }
  ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i <= n; i++) ctx.lineTo(L[i][0], L[i][1]);
  for (let i = n; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath(); ctx.fill();
}
class Flora {
  // up=+1 grows upward from floor, -1 hangs from ceiling; lean tips it away from the rock it grows on
  constructor(x, y, kind, up, seed, lean = 0) {
    this.x = x; this.y = y; this.kind = kind; this.up = up; this.lean = lean;
    this.seed = seed; this.lit = 0; this.t = seed * 10; this.mem = 0;
    this.h = kind === 'kelp' ? 28 + seed * 46 : kind === 'coral' ? 18 + seed * 16 : 10 + seed * 8;
    this.col = kind === 'kelp' ? '120,255,190' : kind === 'coral' ? pick(['255,140,200', '255,180,120', '200,150,255']) : pick(['140,220,255', '180,255,240']);
    const r = mulberry32((seed * 1e9) | 0);
    if (kind === 'coral') this.growCoral(r);
    else if (kind === 'kelp') this.blades = [0, 1, 2].slice(0, 2 + (r() < 0.6 ? 1 : 0)).map((i) => ({ x: (i - 0.8) * 4.5, h: i === 0 ? 1 : 0.5 + r() * 0.35, w: 2.3 + r() * 1.3, ph: r() * TAU }));
    else this.caps = [0, 1, 2].map((i) => ({ x: (i - 1) * 7.5 + (r() - 0.5) * 3, h: i === 1 ? 1 : 0.45 + r() * 0.35, r: 3.4 + r() * 2.2 + (i === 1 ? 1 : 0), a: (i - 1) * 0.22 }));
  }
  // The coral never moves, so its branches are baked once: thick trunk, thinner forks, bright polyps.
  growCoral(r) {
    this.limbs = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]; this.polyps = new Path2D();
    const branch = (x, y, a, len, lv) => {
      const b = a + (r() - 0.5) * 0.5, mx = x + Math.sin(a) * len * 0.5, my = y - Math.cos(a) * len * 0.5, ex = mx + Math.sin(b) * len * 0.5, ey = my - Math.cos(b) * len * 0.5;
      this.limbs[lv].moveTo(x, y); this.limbs[lv].quadraticCurveTo(mx, my, ex, ey);
      if (lv === 3) { this.polyps.moveTo(ex + 1, ey); this.polyps.arc(ex, ey, 1, 0, TAU); return; }
      branch(ex, ey, b - 0.35 - r() * 0.3, len * (0.62 + r() * 0.2), lv + 1);
      branch(ex, ey, b + 0.3 + r() * 0.35, len * (0.62 + r() * 0.2), lv + 1);
    };
    branch(0, 2, 0, this.h * 0.42, 0);
  }
  draw(ctx, time) {
    const a = Math.max(this.lit, this.mem * 0.12);
    if (a < 0.02) return;
    const { x, y, up, h } = this, c = toneOf(this.col);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y); ctx.scale(1, up); ctx.lineCap = 'round';
    if (this.kind === 'kelp') {
      for (const b of this.blades) {
        const pts = [], n = 9, H = h * b.h;
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          pts.push([b.x + Math.sin(this.lean) * H * 0.5 * u * (2 - u) + Math.sin(time * 1.3 + b.ph + u * 3.4) * 6.5 * u, 2 - H * u]);
        }
        // widest a third of the way up, with a gently ruffled edge
        const w = (u) => b.w * (0.45 + 1.5 * u) * (1 - u) * 1.5 * (1 + 0.16 * Math.sin(u * 19 + b.ph)) + 0.25;
        ctx.fillStyle = c.body; ribbon(ctx, pts, w, 0);
        ctx.fillStyle = c.side; ribbon(ctx, pts, w, -1);
        ctx.strokeStyle = c.rim; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts) ctx.lineTo(q[0], q[1]); ctx.stroke();
      }
    } else if (this.kind === 'coral') {
      ctx.rotate(this.lean);
      const W = [4.4, 3.1, 2.1, 1.5];
      ctx.strokeStyle = c.body; for (let i = 0; i < 4; i++) { ctx.lineWidth = W[i] + 1; ctx.stroke(this.limbs[i]); }
      ctx.strokeStyle = c.side; ctx.translate(-0.45, -0.3); for (let i = 0; i < 4; i++) { ctx.lineWidth = W[i] * 0.55; ctx.stroke(this.limbs[i]); }
      ctx.fillStyle = c.rim; ctx.fill(this.polyps);
    } else {
      ctx.rotate(this.lean);
      for (const m of this.caps) { // glowcaps: a stem, a translucent bell with a bright lip, gills beneath
        ctx.save(); ctx.translate(m.x, 2); ctx.rotate(m.a + Math.sin(time * 0.8 + m.x) * 0.05);
        const t = -h * m.h - 3, r = m.r;
        ctx.strokeStyle = c.body; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, t); ctx.stroke();
        ctx.strokeStyle = c.side; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r, t); ctx.bezierCurveTo(-r, t - r * 1.35, r, t - r * 1.35, r, t); ctx.quadraticCurveTo(0, t + r * 0.55, -r, t);
        ctx.fillStyle = c.body; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-r * 0.9, t - 0.4); ctx.bezierCurveTo(-r * 0.85, t - r * 1.15, r * 0.3, t - r * 1.2, r * 0.45, t - r * 0.7); ctx.quadraticCurveTo(-r * 0.3, t - r * 0.75, -r * 0.9, t - 0.4);
        ctx.fillStyle = c.side; ctx.fill();
        ctx.strokeStyle = c.rim; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-r, t); ctx.quadraticCurveTo(0, t + r * 0.55, r, t); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    if (this.lit > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      Glow.draw(ctx, this.col, x, y - up * h * 0.5, h * 0.9 + 10, this.lit * 0.2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
}

// ── The Warden: blind leviathan of the Hollow Heart. Swims through rock. ─
// Hunts purely by sound, can't be stunned, rumbles so you can track it by ear.
class Warden {
  constructor(x, y) {
    this.type = 'warden';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = 38;
    this.body = [];
    for (let i = 0; i < 26; i++) this.body.push({ x: x - i * 16, y });
    this.t = 0; this.reveal = 0; this.stun = 0;
    this.state = 'roam'; this.tx = x; this.ty = y; this.timer = 0;
    this.rumbleT = 2; this.moanT = 5; this.facing = 0;
  }
  hear(x, y, loudness, G) {
    if (dist(this.x, this.y, x, y) > loudness * 1.4) return;
    this.state = 'hunt'; this.tx = x; this.ty = y; this.timer = 0;
    G.hint('warden', 'The Warden heard you. It swims through stone — keep moving, keep quiet.');
  }
  update(dt, G) {
    this.t += dt; this.timer += dt;
    const p = G.player;
    if (G.finaleT > 0) { this.vx *= 0.95; this.vy *= 0.95; }
    else {
      if (this.state === 'roam' && (this.timer > 7 || dist(this.x, this.y, this.tx, this.ty) < 60)) {
        // drift somewhere near the player: it is always circling closer
        const a = rnd(TAU), d = rnd(250, 700);
        this.tx = p.x + Math.cos(a) * d; this.ty = p.y + Math.sin(a) * d; this.timer = 0;
      }
      if (this.state === 'hunt' && (dist(this.x, this.y, this.tx, this.ty) < 50 || this.timer > 9)) { this.state = 'roam'; this.timer = 0; }
      const sp = (this.state === 'hunt' ? 165 : 70) * predMul();
      const dx = this.tx - this.x, dy = this.ty - this.y, l = Math.hypot(dx, dy) || 1;
      const want = Math.atan2(dy, dx);
      this.facing += angDiff(this.facing, want) * Math.min(1, dt * (this.state === 'hunt' ? 1.6 : 0.8));
      this.vx = lerp(this.vx, Math.cos(this.facing) * sp, dt * 1.5);
      this.vy = lerp(this.vy, Math.sin(this.facing) * sp, dt * 1.5);
    }
    // slow serpentine motion
    const sp2 = Math.hypot(this.vx, this.vy) || 1;
    const wig = Math.sin(this.t * 1.6) * 30 * Math.min(1, sp2 / 100);
    this.x += (this.vx + (-this.vy / sp2) * wig) * dt;
    this.y += (this.vy + (this.vx / sp2) * wig) * dt;
    this.body[0].x = this.x; this.body[0].y = this.y;
    for (let i = 1; i < this.body.length; i++) {
      const a = this.body[i - 1], b = this.body[i];
      const ddx = b.x - a.x, ddy = b.y - a.y, d = Math.hypot(ddx, ddy) || 1;
      b.x = a.x + (ddx / d) * 16; b.y = a.y + (ddy / d) * 16;
    }
    // sound: rumble you can track by ear; periodic moan that briefly shows it
    const [pan, v] = G.spatial(this.x, this.y, 2600);
    this.rumbleT -= dt;
    if (this.rumbleT <= 0) { this.rumbleT = this.state === 'hunt' ? 2.2 : 4; Sound.rumble(pan, 0.25 + v * 0.75); if (v > 0.6) G.shake(4 * v); }
    this.moanT -= dt;
    if (this.moanT <= 0) {
      this.moanT = rnd(6, 9);
      G.pings.push(new Ping(G.level, this.x, this.y, 380, { color: '255,90,70', intensity: 0.55, speed: 420, revealEnts: false, width: 2 }));
      this.reveal = Math.max(this.reveal, 0.6);
    }
  }
  // contact test against head and front segments
  hits(px, py, pr) {
    for (let i = 0; i < 8; i++) {
      const b = this.body[i], rr = (i === 0 ? 36 : 28 - i * 1.5) + pr;
      if ((b.x - px) ** 2 + (b.y - py) ** 2 < rr * rr) return true;
    }
    return false;
  }
  draw(ctx) {
    const h = this.body[0];
    const eye = 0.5 + Math.sin(this.t * 2) * 0.2 + (this.state === 'hunt' ? 0.3 : 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) {
      const ex = h.x + Math.cos(this.facing + s * 0.5) * 22, ey = h.y + Math.sin(this.facing + s * 0.5) * 22;
      Glow.draw(ctx, '255,70,50', ex, ey, 22, eye);
      Glow.draw(ctx, '255,220,200', ex, ey, 5, eye);
    }
    ctx.globalCompositeOperation = 'source-over';
    const a = this.reveal;
    if (a < 0.02) return;
    ctx.globalAlpha = a;
    ctx.lineCap = 'round';
    const B = this.body, nb = B.length;
    const nrm = (i) => { const b = B[Math.max(0, i - 1)], c = B[Math.min(nb - 1, i + 1)]; return Math.atan2(c.y - b.y, c.x - b.x) + Math.PI / 2; };
    const ribW = (i) => 34 * Math.sin((i / nb) * Math.PI) + 4;
    // ghostly flesh: a translucent dark-red envelope hugging the ribcage
    ctx.beginPath();
    for (let i = 1; i < nb; i++) { const an = nrm(i), w = ribW(i) * 0.95; const x = B[i].x + Math.cos(an) * w, y = B[i].y + Math.sin(an) * w; if (i === 1) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    for (let i = nb - 1; i >= 1; i--) { const an = nrm(i), w = ribW(i) * 0.95; ctx.lineTo(B[i].x - Math.cos(an) * w, B[i].y - Math.sin(an) * w); }
    ctx.closePath();
    ctx.fillStyle = 'rgba(60,8,10,0.35)'; ctx.fill();
    // ember heart inside the cage, beating
    const hb = B[Math.floor(nb * 0.3)], beat = Math.pow(Math.max(0, Math.sin(this.t * (this.state === 'hunt' ? 7 : 3.5))), 6);
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, '255,60,30', hb.x, hb.y, 46 + beat * 18, (0.25 + beat * 0.45) * a);
    ctx.globalCompositeOperation = 'source-over';
    // ribs: tapered crescents, curling with a slow breath
    for (let i = 2; i < nb - 1; i++) {
      const b = B[i], an = nrm(i), w = ribW(i), curl = Math.sin(this.t * 2 + i * 0.4) * 0.15;
      const back = an - Math.PI / 2; // towards the tail
      for (const sg of [1, -1]) {
        const ex = b.x + Math.cos(an + curl * sg) * w * sg, ey = b.y + Math.sin(an + curl * sg) * w * sg;
        const cx = b.x + Math.cos(an) * w * 0.55 * sg + Math.cos(back) * 9, cy = b.y + Math.sin(an) * w * 0.55 * sg + Math.sin(back) * 9;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.strokeStyle = 'rgba(120,90,70,0.5)'; ctx.lineWidth = 3.4; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,236,205,0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    // spine: vertebrae, each a small shaded bone
    for (let i = nb - 1; i >= 0; i--) {
      const b = B[i], r = 3.2 * (1 - i / nb) + 1.6;
      const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, 0, b.x, b.y, r);
      g.addColorStop(0, 'rgba(255,245,225,0.95)'); g.addColorStop(1, 'rgba(150,115,90,0.9)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
    }
    // skull
    ctx.save(); ctx.translate(B[0].x, B[0].y); ctx.rotate(this.facing);
    const jaw = this.state === 'hunt' ? 0.2 + Math.sin(this.t * 6) * 0.08 : 0.06;
    const cran = () => {
      ctx.beginPath();
      ctx.moveTo(54, -4); ctx.quadraticCurveTo(44, -24, 18, -30); // snout ridge to brow
      ctx.quadraticCurveTo(4, -40, -12, -34); ctx.quadraticCurveTo(-32, -26, -28, 0);
      ctx.quadraticCurveTo(-32, 26, -12, 34); ctx.quadraticCurveTo(4, 40, 18, 30);
      ctx.quadraticCurveTo(44, 24, 54, 4); ctx.closePath();
    };
    cran();
    const sg = ctx.createRadialGradient(0, -12, 4, 6, 0, 48);
    sg.addColorStop(0, 'rgba(255,238,210,0.55)'); sg.addColorStop(0.6, 'rgba(160,120,95,0.35)'); sg.addColorStop(1, 'rgba(40,20,14,0.5)');
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,232,200,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    // brow ridges and eye sockets
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    for (const sg2 of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(20, sg2 * 15, 9, 6.5, sg2 * 0.35, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,232,200,0.7)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(20, sg2 * 15, 10.5, sg2 > 0 ? 0.2 : Math.PI + 0.2, sg2 > 0 ? Math.PI - 0.6 : TAU - 0.6); ctx.stroke();
    }
    // nostril pits
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.beginPath(); ctx.ellipse(44, -4, 3, 1.6, 0, 0, TAU); ctx.ellipse(44, 4, 3, 1.6, 0, 0, TAU); ctx.fill();
    // jawline and fangs
    ctx.strokeStyle = 'rgba(255,232,200,0.8)'; ctx.lineWidth = 1.5;
    for (const sg2 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(52, sg2 * (6 + jaw * 20)); ctx.quadraticCurveTo(30, sg2 * (16 + jaw * 14), -6, sg2 * 26); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,240,215,0.95)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const x = 50 - i * 5.5, L = (i === 1 ? 9 : 5.5) - i * 0.3;
      for (const sg2 of [-1, 1]) { const y0 = sg2 * (5 + jaw * 18 * (1 - i / 10)); ctx.moveTo(x - 1.6, y0); ctx.lineTo(x + 1.6, y0); ctx.lineTo(x - 0.5, y0 - sg2 * L); }
    }
    ctx.fill();
    ctx.restore();
    ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
  }
}

// ── Shade: a manta of living darkness. Hunts LIGHT, not sound. ──────────
// Stillness dims the player's glow (p.hidden) and makes it lose interest.
class Shade {
  constructor(x, y) {
    this.type = 'shade';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = 20;
    this.t = rnd(10); this.reveal = 0; this.stun = 0; this.facing = rnd(TAU);
    this.state = 'drift'; this.timer = 0; this.wa = rnd(TAU); this.target = null; this.lostT = 0;
  }
  update(dt, G) {
    this.t += dt; this.timer += dt;
    const p = G.player, lv = G.level;
    if (this.stun > 0) {
      this.stun -= dt; this.vx *= Math.exp(-dt * 3); this.vy *= Math.exp(-dt * 3);
    } else {
      const dP = dist(this.x, this.y, p.x, p.y);
      // flares are irresistible
      if (this.state !== 'swoop') {
        let fl = null, fd = 420;
        for (const f of G.flares) { const d = dist(this.x, this.y, f.x, f.y); if (d < fd && f.life > 0.5) { fd = d; fl = f; } }
        if (fl) { this.state = 'feed'; this.target = fl; }
        else if (this.state === 'feed') { this.state = 'drift'; this.target = null; }
      }
      const visible = !p.dead && !p.hidden && !(p.shed > 0) && dP < 330 && lv.los(this.x, this.y, p.x, p.y);
      if (this.state === 'drift' && visible) {
        this.state = 'stalk'; this.timer = 0; this.lostT = 0;
        G.hint('shade', 'A Shade hunts LIGHT, not sound. Stop moving to dim your glow and hide.');
      }
      let tx = this.x, ty = this.y, sp = 0, k = 2;
      if (this.state === 'drift') {
        this.wa += (Math.sin(this.t * 0.4) * 0.8 + rnd(-0.6, 0.6)) * dt;
        tx = this.x + Math.cos(this.wa) * 100; ty = this.y + Math.sin(this.wa) * 100; sp = 55;
      } else if (this.state === 'feed') {
        const f = this.target;
        tx = f.x; ty = f.y; sp = 170; k = 3;
        if (dist(this.x, this.y, f.x, f.y) < 26) {
          f.life = Math.min(f.life, 0.01);
          G.fx.burst(f.x, f.y, 24, 120, 0.8, 3, '120,80,180');
          this.state = 'drift'; this.target = null;
        }
      } else if (this.state === 'stalk') {
        tx = p.x; ty = p.y; sp = 105 * predMul(); k = 2.5;
        this.lostT = visible ? 0 : this.lostT + dt;
        if (this.lostT > 1.1) { this.state = 'drift'; this.timer = 0; }
        else if (dP < 160 && visible) {
          // telegraph: hover, flare the wings, hiss — then swoop
          this.state = 'windup'; this.timer = 0;
          const [pan, v] = G.spatial(this.x, this.y, 900); Sound.hiss(pan, v * 0.7);
          G.hint('shadeswoop', 'The Shade is about to swoop! Freeze NOW, or dash aside.');
        }
      } else if (this.state === 'windup') {
        sp = 0; k = 6; this.reveal = Math.max(this.reveal, 0.7);
        // freezing on the tell works: letting go of movement for ~0.25 s calls it off
        if (p.hidden || (p.noInputT || 0) > 0.25) { this.state = 'drift'; this.timer = 0; this.lostT = 0; G.hint('shadefroze', 'You froze — the Shade lost you.'); }
        else if (this.timer > 0.5) {
          this.state = 'swoop'; this.timer = 0;
          const a = Math.atan2(p.y - this.y, p.x - this.x);
          this.vx = Math.cos(a) * 430 * predMul(); this.vy = Math.sin(a) * 430 * predMul();
          Sound.dash();
        }
      } else if (this.state === 'swoop') {
        sp = -1;
        if (this.timer > 0.5) { this.state = 'recover'; this.timer = 0; }
      } else if (this.state === 'recover') {
        sp = 20;
        if (this.timer > 1.3) this.state = 'drift';
      }
      else this.state = 'drift'; // any unknown state (e.g. set externally) falls back safely
      if (sp >= 0) {
        let dx = tx - this.x, dy = ty - this.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        this.vx = lerp(this.vx, dx * sp, Math.min(1, dt * k)); this.vy = lerp(this.vy, dy * sp, Math.min(1, dt * k));
      }
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (lv.collide(this, this.r, 0.4) && this.state === 'drift') this.wa += Math.PI * 0.6;
    const s = Math.hypot(this.vx, this.vy);
    if (s > 10) this.facing += angDiff(this.facing, Math.atan2(this.vy, this.vx)) * Math.min(1, dt * 4);
  }
  draw(ctx) {
    const flap = this.state === 'windup' ? 0.9 + Math.sin(this.t * 30) * 0.15 : Math.sin(this.t * (this.state === 'swoop' ? 14 : 3)) * 0.35;
    const wav = this.t * (this.state === 'swoop' ? 12 : 4);
    // a halo of darkness: it drinks the light around it
    const dk = ctx.createRadialGradient(this.x, this.y, 10, this.x, this.y, 70);
    dk.addColorStop(0, 'rgba(0,0,0,0.55)'); dk.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dk; ctx.beginPath(); ctx.arc(this.x, this.y, 70, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.facing);
    // manta silhouette: leading edges sweep back to the wingtips; trailing edges ripple
    const tip = 34 + flap * 14;
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(22, -4);
      ctx.quadraticCurveTo(10, -16, -4, -tip);
      ctx.bezierCurveTo(-10, -tip * 0.7 + Math.sin(wav) * 4, -14, -14 + Math.sin(wav - 1) * 3, -22, -5);
      ctx.lineTo(-28, 0);
      ctx.lineTo(-22, 5);
      ctx.bezierCurveTo(-14, 14 + Math.sin(wav - 1) * 3, -10, tip * 0.7 + Math.sin(wav) * 4, -4, tip);
      ctx.quadraticCurveTo(10, 16, 22, 4);
      // cephalic horns
      ctx.quadraticCurveTo(30, 6, 28, 2); ctx.lineTo(24, 0); ctx.lineTo(28, -2); ctx.quadraticCurveTo(30, -6, 22, -4);
      ctx.closePath();
    };
    // whip tail
    ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    const tail = () => { ctx.beginPath(); ctx.moveTo(-26, 0); for (let k = 1; k <= 8; k++) ctx.lineTo(-26 - k * 6, Math.sin(wav * 0.8 - k * 0.6) * k * 0.9); };
    tail(); ctx.stroke();
    body();
    ctx.fillStyle = 'rgba(0,0,0,0.92)';
    ctx.fill();
    if (this.reveal > 0.02) {
      const col = this.stun > 0 ? '160,200,255' : '170,120,255';
      ctx.globalAlpha = this.reveal;
      // faint wing ribs, as if sound glances off the membrane
      ctx.strokeStyle = `rgba(${col},0.28)`; ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) {
        const a = 0.35 + k * 0.32, len = tip * (0.95 - k * 0.12);
        ctx.moveTo(4, sg * 3); ctx.quadraticCurveTo(-2, sg * len * 0.5, -4 - k * 5 + Math.sin(wav - k) * 2, sg * len * Math.cos(a * 0.4));
      }
      ctx.stroke();
      ctx.strokeStyle = `rgba(${col},0.9)`; ctx.lineWidth = 1.5; body(); ctx.stroke();
      ctx.strokeStyle = `rgba(${col},0.45)`; ctx.lineWidth = 1; tail(); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'butt';
    // faint pale eyes, brighter when it has seen you
    const e = this.state === 'windup' ? 1 : this.state === 'stalk' || this.state === 'swoop' ? 0.9 : 0.22;
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, '200,170,255', 14, -7, 5, e);
    Glow.draw(ctx, '200,170,255', 14, 7, 5, e);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

// ── Hydrothermal vent (depth 5+) ──────────────────────────────────────
// A chimney on the cave floor that breathes on a cycle: idle → rumble (a 1.1 s tell) →
// erupt (1.4 s). An eruption shoves anything in its column upward, throws out a warm
// light that reveals the rock around it (a free look without pinging), and is loud:
// hunters come to see. Time your passage, or use it as a lantern and a decoy.
class Vent {
  constructor(x, y, seed) {
    this.x = x; this.y = y; this.seed = seed;
    this.period = 6.5 + seed * 3;
    this.t = seed * this.period; // stagger
    this.state = 'idle'; this.st = 0;
    this.lit = 0; this.mem = 0; this.heat = 0;
    this.H = 230; // column height (world px)
  }
  get cx() { return this.x; }
  get cy() { return this.y - 14; }
  inColumn(x, y, pad = 0) { return Math.abs(x - this.x) < 34 + pad && y < this.y + 6 && y > this.y - this.H - pad; }
  update(dt) {
    this.t += dt; this.st += dt;
    let ev = null;
    if (this.state === 'idle' && this.t >= this.period) { this.state = 'rumble'; this.st = 0; ev = 'rumble'; }
    else if (this.state === 'rumble' && this.st >= 1.1) { this.state = 'erupt'; this.st = 0; ev = 'erupt'; }
    else if (this.state === 'erupt' && this.st >= 1.4) { this.state = 'idle'; this.st = 0; this.t = 0; }
    const target = this.state === 'erupt' ? 1 - Math.max(0, this.st - 0.9) / 0.5 : this.state === 'rumble' ? 0.25 + 0.25 * (this.st / 1.1) : 0;
    this.heat += (target - this.heat) * Math.min(1, dt * 6);
    this.lit = Math.max(0, this.lit - dt * 0.35);
    return ev;
  }
  draw(ctx, time) {
    const a = Math.max(this.lit, this.mem * 0.14, this.heat * 0.9);
    if (a < 0.02) return;
    const { x, y } = this;
    // chimney: a squat, cracked mound with a glowing throat
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 4); ctx.quadraticCurveTo(x - 18, y - 6, x - 9, y - 16); ctx.lineTo(x - 5, y - 14);
    ctx.lineTo(x + 5, y - 14); ctx.lineTo(x + 9, y - 16); ctx.quadraticCurveTo(x + 18, y - 6, x + 26, y + 4); ctx.closePath();
    ctx.fillStyle = `rgba(40,26,22,${Math.min(0.9, a * 1.2)})`; ctx.fill();
    ctx.strokeStyle = `rgba(255,170,110,${a * 0.75})`; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 14, y - 2); ctx.lineTo(x - 8, y - 8); ctx.moveTo(x + 12, y - 1); ctx.lineTo(x + 7, y - 9);
    ctx.strokeStyle = `rgba(255,140,80,${a * 0.5 + this.heat * 0.4})`; ctx.stroke();
    if (this.heat > 0.03) {
      Glow.draw(ctx, '255,150,80', x, y - 14, 30 + this.heat * 40, this.heat * 0.8);
      if (this.state === 'erupt') { // the column: a shimmering sheet of rising heat
        const k = Math.min(1, this.st / 0.25), h = this.H * k;
        const g = ctx.createLinearGradient(x, y - 14, x, y - 14 - h);
        g.addColorStop(0, `rgba(255,190,130,${0.28 * this.heat})`); g.addColorStop(1, 'rgba(255,190,130,0)');
        ctx.fillStyle = g;
        const wob = Math.sin(time * 9) * 4;
        ctx.beginPath(); ctx.moveTo(x - 8, y - 14); ctx.quadraticCurveTo(x - 30 + wob, y - 14 - h * 0.5, x - 26 - wob, y - 14 - h);
        ctx.lineTo(x + 26 + wob, y - 14 - h); ctx.quadraticCurveTo(x + 30 - wob, y - 14 - h * 0.5, x + 8, y - 14); ctx.closePath(); ctx.fill();
      }
    }
  }
}

// ── Fallen light (the Hollow Heart) ────────────────────────────────────
// What is left of a creature that came down before you: a curled, ashen shape with a
// last ember of glow. Touch it and that light is yours — a mended shell (or a flare) —
// but it leaves singing, and the Warden hears everything that sings.
class FallenLight {
  constructor(x, y, seed) {
    this.x = x; this.y = y; this.seed = seed;
    this.taken = false; this.lit = 0; this.mem = 0; this.rise = 0; // rise: 0..1 after release
  }
  update(dt) {
    this.lit = Math.max(0, this.lit - dt * 0.3);
    if (this.taken) this.rise = Math.min(1, this.rise + dt * 0.45);
  }
  draw(ctx, time) {
    const { x, seed } = this, y = this.y + Math.sin(time * 0.7 + seed * 9) * 3;
    if (this.taken) { // the soul rising away, fading
      if (this.rise >= 1) return;
      const k = 1 - this.rise, ry = y - this.rise * 120;
      Glow.draw(ctx, '255,225,170', x, ry, 30 + this.rise * 30, k * 0.6);
      ctx.fillStyle = `rgba(255,240,210,${k})`; ctx.beginPath(); ctx.arc(x, ry, 2.5 * k + 1, 0, TAU); ctx.fill();
      return;
    }
    // the ember: always faintly visible, a heartbeat of warmth in the dark
    const beat = 0.5 + 0.5 * Math.pow(Math.max(0, Math.sin(time * 2.2 + seed * 5)), 6);
    Glow.draw(ctx, '255,200,140', x, y, 34 + beat * 14, 0.26 + beat * 0.2 + this.lit * 0.2);
    ctx.fillStyle = `rgba(255,235,200,${0.6 + beat * 0.4})`; ctx.beginPath(); ctx.arc(x + 3, y - 1, 2.4, 0, TAU); ctx.fill();
    const a = Math.max(this.lit, this.mem * 0.18);
    if (a < 0.02) return;
    // the husk: a curled body and a frayed tail, ashen grey
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.6 + seed * 0.8); ctx.scale(1.6, 1.6);
    ctx.strokeStyle = `rgba(215,205,195,${Math.min(1, a * 0.95)})`; ctx.fillStyle = `rgba(80,70,64,${Math.min(0.9, a * 0.8)})`; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(0, 0, 10, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, 2);
    ctx.quadraticCurveTo(-20, 10, -14, 18); ctx.quadraticCurveTo(-8, 22, -4, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, -1); ctx.quadraticCurveTo(-22, 2, -24, 12); ctx.stroke();
    ctx.fillStyle = `rgba(20,16,14,${a * 0.8})`; ctx.beginPath(); ctx.arc(5, -2, 1.5, 0, TAU); ctx.fill();
    ctx.restore();
    // ash motes drifting up from it
    for (let i = 0; i < 4; i++) {
      const u = (time * 0.25 + i / 4 + seed) % 1;
      ctx.fillStyle = `rgba(220,205,190,${a * 0.5 * (1 - u)})`;
      ctx.beginPath(); ctx.arc(x + Math.sin(u * 6 + i) * 6, y - u * 40, 1.1, 0, TAU); ctx.fill();
    }
  }
}

// ── Great bell (Abyssal Cathedral) ─────────────────────────────────────
// Hung from the vault on a chain. On its own slow clock it swings (the tell), then tolls:
// a dim wave washes the cathedral, and for a moment the toll drowns every other sound.
// Hunters can't hear you under it: the Cathedral's rhythm is "wait for the bell, then be loud".
class Bell {
  constructor(x, y, len, seed) {
    this.x = x; this.y = y; this.len = len; this.seed = seed; // (x, y) = ceiling anchor
    this.period = 17 + seed * 5;
    this.t = this.period * (0.35 + seed * 0.4); // the first toll comes a few seconds in
    this.state = 'idle'; this.st = 0;
    this.lit = 0; this.mem = 0; this.ring = 0; this.ang = 0;
  }
  get cx() { return this.x + Math.sin(this.ang) * this.len; }
  get cy() { return this.y + Math.cos(this.ang) * this.len + 14; }
  update(dt) {
    this.t += dt; this.st += dt;
    let ev = null;
    if (this.state === 'idle' && this.t >= this.period) { this.state = 'swing'; this.st = 0; ev = 'swing'; }
    else if (this.state === 'swing' && this.st >= 1.2) { this.state = 'idle'; this.st = 0; this.t = 0; this.ring = 1; ev = 'toll'; }
    // the swing builds over the tell, the strike throws it to full, then it settles slowly
    const amp = this.state === 'swing' ? 0.22 * (this.st / 1.2) : 0.3 * this.ring;
    this.ang = Math.sin((this.state === 'swing' ? this.st : this.t + 1.2) * 3.2) * amp;
    this.ring = Math.max(0, this.ring - dt * 0.28);
    this.lit = Math.max(0, this.lit - dt * 0.3);
    return ev;
  }
  draw(ctx, time) {
    const a = Math.max(this.lit, this.mem * 0.14, this.ring * 0.9);
    if (a < 0.02) return;
    const { x, y, len } = this, bx = this.cx, by = this.y + Math.cos(this.ang) * len;
    // chain: little links along the rope
    ctx.strokeStyle = `rgba(200,170,130,${a * 0.6})`; ctx.lineWidth = 1.1;
    const n = Math.max(3, Math.floor(len / 9));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, lx = x + (bx - x) * u, ly = y + (by - y) * u;
      ctx.beginPath(); ctx.ellipse(lx, ly, i % 2 ? 1.4 : 2.4, 3.2, this.ang, 0, TAU); ctx.stroke();
    }
    if (this.ring > 0.03) Glow.draw(ctx, '255,190,120', bx, by + 18, 40 + this.ring * 70, this.ring * 0.42);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(-this.ang);
    // the bell: crown, waisted shoulders, flared lip
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.quadraticCurveTo(-13, 2, -14, 12);
    ctx.quadraticCurveTo(-15, 24, -24, 32); ctx.quadraticCurveTo(0, 37, 24, 32);
    ctx.quadraticCurveTo(15, 24, 14, 12); ctx.quadraticCurveTo(13, 2, 7, 0); ctx.closePath();
    const g = ctx.createLinearGradient(-24, 0, 24, 0);
    g.addColorStop(0, `rgba(60,38,22,${Math.min(0.95, a * 1.3)})`); g.addColorStop(0.35, `rgba(140,96,52,${Math.min(0.95, a * 1.2)})`);
    g.addColorStop(0.55, `rgba(92,60,32,${Math.min(0.95, a * 1.2)})`); g.addColorStop(1, `rgba(36,22,14,${Math.min(0.95, a * 1.3)})`);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = `rgba(255,200,140,${a * 0.8})`; ctx.lineWidth = 1.2; ctx.stroke();
    // bands and the crown loop
    ctx.strokeStyle = `rgba(255,210,150,${a * 0.45})`; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-14, 10); ctx.quadraticCurveTo(0, 13, 14, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-20, 28); ctx.quadraticCurveTo(0, 32, 20, 28); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -2, 3, Math.PI, 0); ctx.stroke();
    // clapper, swinging a beat behind the bell
    const cl = Math.sin(time * 3.2 - 0.8) * this.ring * 0.4;
    ctx.fillStyle = `rgba(255,210,150,${a * 0.7})`;
    ctx.beginPath(); ctx.arc(Math.sin(cl) * 26, 30 + Math.cos(cl) * 2, 2.6, 0, TAU); ctx.fill();
    // the strike: a bright line along the lip
    if (this.ring > 0.4) { ctx.strokeStyle = `rgba(255,240,210,${(this.ring - 0.4) * 1.4})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-23, 32); ctx.quadraticCurveTo(0, 37, 23, 32); ctx.stroke(); }
    ctx.restore();
  }
}

// ── Bone field (Bone Gardens, and the Choir of Teeth) ─────────────────
// A drift of old bones on the cave floor. Brush through it and it rattles: loud, and
// every hunter nearby hears. Swim above it and it stays silent. Hunters set it off too,
// which is how you hear them coming.
// Bone shapes in ivory, unit-sized and shared by every field. Kept well below white so the
// bloom pass leaves them as shapes rather than one bright smear.
const BONE = (() => {
  const long = new Path2D('M-10 -1.5 Q0 -0.5 10 -1.5 C10 -5 15 -4.6 14 -1 Q13.4 0 14 1 C15 4.6 10 5 10 1.7 Q0 0.9 -10 1.7 C-10 5 -15 4.6 -14 1 Q-13.4 0 -14 -1 C-15 -4.6 -10 -5 -10 -1.5 Z');
  const longLit = new Path2D('M-13.6 -1.6 C-13.8 -3.6 -11 -3.6 -10.4 -1.4 Q0 -0.4 10.4 -1.4 C11 -3.6 13.8 -3.6 13.6 -1.6 Q0 0.6 -13.6 -1.6 Z');
  const rib = new Path2D('M-2.4 3 C-6 -8 -1 -21 12 -25 C4 -18 0.5 -8 2.4 3 Z');
  const ribLit = new Path2D('M-2.4 3 C-6 -8 -1 -21 12 -25 C3 -20 -2.6 -9 -1 3 Z');
  const skull = new Path2D('M-9 -1 C-10 -11 4 -14 8 -7 C9.5 -4.5 13 -2.5 13.5 0 L12.5 2 L4 2.4 L2 4 L-5 3.4 Z');
  const skullLit = new Path2D('M-9 -1 C-10 -11 4 -14 8 -7 C4 -10 -5 -9 -6.5 -2 Z');
  const holes = new Path2D('M1 -4.6 A2.3 2.3 0 1 0 5.6 -4.6 A2.3 2.3 0 1 0 1 -4.6 Z M9.2 -2 L11.2 -1.2 L9.6 -0.6 Z');
  const jaw = new Path2D('M-3 4.6 L3 5 L12 3.4 L12.4 4.8 L3.5 7.4 L-4 6.4 Z');
  return { long: [long, longLit], rib: [rib, ribLit], skull: [skull, skullLit, holes, jaw] };
})();
// The rock surface below (x, y) relative to y, or null for a wall or a drop too deep to rest on.
function floorUnder(level, x, y, up = 34, down = 46) {
  if (level.solidWorld(x, y - up)) return null;
  for (let q = -up; q < down; q += 2) if (level.solidWorld(x, y + q + 2) && level.solidWorld(x, y + q + 12)) return q + 2; // real ground, not the lip of a ledge
  return null;
}
const spanOf = (list) => Math.max(...list.map((s) => s.x)) - Math.min(...list.map((s) => s.x));
class BoneField {
  constructor(x, y, seed, level) {
    this.x = x; this.y = y; this.seed = seed;
    this.w = 150; this.h = 38;
    this.lit = 0; this.mem = 0; this.shake = 0; this.cd = 0;
    const r = mulberry32((seed * 1e9) | 0);
    // The rock under the field, sampled every 6 px; null where the ledge has fallen away.
    this.floor = []; for (let q = -78; q <= 78; q += 6) this.floor.push(level ? floorUnder(level, x + q, y) : 0);
    this.bones = [];
    const put = (kind, bx, a, s) => {
      const rests = (q) => this.floorAt(q) !== null && (kind === 'rib' || (this.floorAt(q - 9) !== null && this.floorAt(q + 9) !== null));
      while (!rests(bx) && Math.abs(bx) > 3) bx *= 0.75; // no ledge under it, or half inside a wall: slide it back
      const g = this.floorAt(bx) || 0, l = this.floorAt(bx - 9), t = this.floorAt(bx + 9);
      const slope = Math.atan2((t ?? g) - (l ?? g), l === null || t === null ? 9 : 18);
      this.bones.push({ kind, x: bx, y: g, a: a + slope * (kind === 'rib' ? 0.4 : 1), s });
    };
    // what is left of a ribcage, still standing
    const n = 3 + Math.floor(r() * 3), dir = r() < 0.5 ? -1 : 1, cx = (r() - 0.5) * 60;
    for (let i = 0; i < n; i++) put('rib', cx + (i - (n - 1) / 2) * 12, (r() - 0.5) * 0.2, dir * (0.7 + 0.45 * Math.sin((i + 0.7) / (n + 0.4) * Math.PI) + r() * 0.1));
    const m = 5 + Math.floor(r() * 3);
    for (let i = 0; i < m; i++) put('long', (r() - 0.5) * this.w * 0.9, (r() - 0.5) * 0.5, 0.65 + r() * 0.4);
    put('skull', cx + dir * (n * 6 + 14), dir * 0.08, dir * (0.95 + r() * 0.3));
  }
  floorAt(q) { const v = this.floor[Math.round((q + 78) / 6)]; return v === undefined ? null : v; }
  contains(x, y, pad = 0) {
    if (Math.abs(x - this.x) >= this.w / 2 + pad) return false;
    const f = this.floorAt(clamp(x - this.x, -75, 75));
    return f !== null && y > this.y + f - this.h - pad && y < this.y + f + 12;
  }
  draw(ctx, time) {
    const a = Math.max(this.lit, this.mem * 0.14);
    if (a < 0.02) return;
    ctx.save(); ctx.translate(this.x, this.y); ctx.globalAlpha = a;
    for (const b of this.bones) {
      const j = this.shake > 0.02 ? Math.sin(time * 60 + b.x) * 2.2 * this.shake : 0, k = Math.abs(b.s), P = BONE[b.kind];
      ctx.save(); ctx.translate(b.x + j, b.y - (b.kind === 'rib' ? 0 : 2 * k) - Math.abs(j) * 0.6); ctx.rotate(b.a + j * 0.05); ctx.scale(b.s, k);
      ctx.strokeStyle = 'rgb(16,16,24)'; ctx.lineWidth = 1.2; ctx.stroke(P[0]); // dark edge, so overlapping bones stay separate
      ctx.fillStyle = 'rgb(104,98,92)'; ctx.fill(P[0]);
      ctx.fillStyle = 'rgb(178,168,146)'; ctx.fill(P[1]);
      if (P[2]) { ctx.fillStyle = 'rgb(104,98,92)'; ctx.fill(P[3]); ctx.fillStyle = 'rgb(12,12,20)'; ctx.fill(P[2]); }
      ctx.restore();
    }
    ctx.restore();
  }
}

// ── Kelp bed (Kelp Catacombs) ─────────────────────────────────────────
// A dense stand of tall kelp. Inside it you are hidden even while you swim (your glow
// is lost among the fronds), but a dash tears through it with a loud rustle. Drawn in
// front of the player, the stalks lean away as you push through them.
const KELP_TONE = tones(110, 235, 170);
class KelpBed {
  constructor(x, y, seed, level) {
    this.x = x; this.y = y; this.seed = seed;
    const r = mulberry32((seed * 1e9) | 0);
    this.w = 120 + r() * 50; this.h = 130 + r() * 50;
    this.lit = 0; this.mem = 0; this.cd = 0; this.part = 0; this.px = 0;
    this.stalks = [];
    const n = 8 + Math.floor(r() * 5);
    for (let i = 0; i < n; i++) {
      const s = { x: (i / (n - 1) - 0.5) * this.w + (r() - 0.5) * 12, y: 0, h: this.h * (0.6 + r() * 0.45), ph: r() * TAU, lean: 0 };
      if (level) { // root it in the rock: past the edge of the ledge, slide it back on; under a roof, stop short
        let g; while ((g = floorUnder(level, x + s.x, y, 60, 80)) === null && Math.abs(s.x) > 3) s.x *= 0.8;
        s.y = (g || 0) + 2;
        const top = s.h; s.h = 24; while (s.h < top && !level.solidWorld(x + s.x, y + s.y - s.h - 10)) s.h += 6;
      }
      this.stalks.push(s);
    }
  }
  contains(x, y) { return Math.abs(x - this.x) < this.w / 2 && y < this.y + 4 && y > this.y - this.h * 0.95; }
  update(dt, p) {
    this.cd -= dt;
    this.lit = Math.max(0, this.lit - dt * 0.3);
    for (const s of this.stalks) {
      let target = 0;
      if (p && !p.dead) { const dx = this.x + s.x - p.x, dy = p.y - this.y; if (Math.abs(dx) < 40 && dy > -s.h && dy < 10) target = Math.sign(dx || 1) * (1 - Math.abs(dx) / 40) * 22; }
      s.lean += (target - s.lean) * Math.min(1, dt * 6);
    }
  }
  draw(ctx, time, front) {
    const a = Math.max(this.lit, this.mem * 0.14);
    if (a < 0.02) return;
    ctx.lineCap = 'round';
    for (let i = 0; i < this.stalks.length; i++) {
      if ((i % 2 === 0) !== front) continue; // half behind the player, half in front
      const s = this.stalks[i], bx = this.x + s.x, by = this.y + s.y, seg = 9, sh = s.h / seg;
      let x = bx, y = by; const pts = [[x, y]];
      for (let k = 1; k <= seg; k++) {
        const f = k / seg;
        x = bx + Math.sin(time * 0.9 + s.ph + f * 2.2) * 9 * f + s.lean * f * f;
        y = by - sh * k; pts.push([x, y]);
      }
      // front stalks stay see-through: you must always be able to find yourself in the kelp
      ctx.globalAlpha = a * (front ? 0.5 : 0.9);
      const c = KELP_TONE;
      // fronds: broad blades off alternate sides, darker below the midrib, each on a little float
      for (let k = 1; k < pts.length; k++) {
        const [qx, qy] = pts[k], side = k % 2 ? 1 : -1, L = 25 - k * 1.3 + (k % 3) * 3, sw = Math.sin(time * 1.3 + s.ph + k * 0.8) * 4;
        const tx = qx + side * L * 0.8 + sw, ty = qy - L * 0.75, mx = qx + side * L * 0.55, my = qy - L * 0.12;
        ctx.fillStyle = c.body; ctx.beginPath(); ctx.moveTo(qx, qy);
        ctx.quadraticCurveTo(mx + side * 4, my + 5, tx, ty); ctx.quadraticCurveTo(mx - side * 5, my - 5, qx, qy); ctx.fill();
        ctx.fillStyle = c.side; ctx.beginPath(); ctx.moveTo(qx, qy);
        ctx.quadraticCurveTo(mx, my, tx, ty); ctx.quadraticCurveTo(mx - side * 5, my - 5, qx, qy); ctx.fill();
        ctx.beginPath(); ctx.arc(qx + side * 1.8, qy, 1.7, 0, TAU); ctx.fill();
      }
      const w = (u) => (front ? 2.6 : 2.2) * (1 - u * 0.75);
      ctx.fillStyle = c.body; ribbon(ctx, pts, w, 0);
      ctx.fillStyle = c.side; ribbon(ctx, pts, w, -1);
    }
    ctx.globalAlpha = 1;
  }
}

// ── Murmur pocket (Murmuring Dark) ────────────────────────────────────
// A knot of water where the dark repeats what it hears. When your ping washes over it,
// a moment later a phantom of you appears there and pings back. Hunters chase the
// phantom; its echo shows you what is around it. A decoy you can throw with your voice.
class MurmurPocket {
  constructor(x, y, seed) {
    this.x = x; this.y = y; this.seed = seed;
    this.cd = 0; this.pending = -1; this.lit = 0; this.mem = 0;
    this.phantom = 0; // > 0 while the phantom shows
  }
  draw(ctx, time, form) {
    const a = Math.max(this.lit, this.mem * 0.12);
    if (a > 0.02) { // a slow ring of murmuring motes
      for (let i = 0; i < 9; i++) {
        const ang = time * 0.6 * (i % 2 ? 1 : -1) + i * 0.7 + this.seed * 6, r = 26 + Math.sin(time * 1.3 + i) * 6;
        ctx.fillStyle = `rgba(185,165,255,${a * 0.6})`;
        ctx.beginPath(); ctx.arc(this.x + Math.cos(ang) * r, this.y + Math.sin(ang) * r * 0.7, 1.4, 0, TAU); ctx.fill();
      }
    }
    if (this.phantom > 0) { // the phantom: your glow, hollow and wavering
      const k = Math.min(1, this.phantom / 0.4) * Math.min(1, (2.6 - this.phantom) / 0.3); // fade in 0.3 s, out over the last 0.4 s
      const wob = Math.sin(time * 7) * 2;
      Glow.draw(ctx, form.glow, this.x + wob, this.y, 70, 0.45 * k);
      ctx.globalAlpha = 0.55 * k; ctx.strokeStyle = form.mid; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(this.x + wob, this.y, 11, 8, Math.sin(time) * 0.3, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(this.x + wob - 11, this.y); ctx.lineTo(this.x + wob - 20, this.y - 5); ctx.lineTo(this.x + wob - 20, this.y + 5); ctx.closePath(); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
