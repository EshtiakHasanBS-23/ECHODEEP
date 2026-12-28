'use strict';
// ── Depth goals: what opens the Rift ───────────────────────────────────
// Most depths ask for shards. Depths 3, 5 and 7 (and some Endless depths) ask for something else:
//   voices: ping beside each of three stones, then stay in its ring while its song calls hunters
//   star:   find the drowned star and carry it to the Rift. It slows you, shines and chimes;
//           a dash or a wound shakes it loose
// Shards on those depths are optional: score, and a mended shell for finding them all.
const GOALS = {
  voices: { icon: '♪', name: 'Three Voices', desc: 'Ping beside each stone, then stay in its ring until its song ends.' },
  star: { icon: '★', name: 'The Drowned Star', desc: 'Find the star and carry it to the Rift. Dash to let it go.' },
};
const VOICE_R = 165, VOICE_T = 5;

class VoiceStone {
  constructor(x, y, n) { this.x = x; this.y = y; this.n = n; this.k = 0; this.singing = false; this.done = false; this.reveal = 0; this.known = false; this.beat = 0; this.t = n * 2; this.inside = false; }
  draw(ctx) {
    const live = this.done ? 1 : this.singing ? 0.75 + 0.25 * Math.sin(this.t * 6) : 0;
    const a = Math.max(this.reveal, this.known ? 0.45 : 0.05, live);
    const col = this.done ? '255,220,150' : '150,225,255';
    ctx.save(); ctx.translate(this.x, this.y);
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, col, 0, 0, 60 + live * 50, a * (0.18 + live * 0.3));
    if (this.known && !this.done) { // the ring you must stay inside, filling as the song goes on
      const pulse = this.singing ? 0.55 : 0.2 + 0.08 * Math.sin(this.t * 2);
      ctx.setLineDash([4, 9]); ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(${col},${pulse})`;
      ctx.beginPath(); ctx.arc(0, 0, VOICE_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (this.k > 0) {
        ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(${this.inside ? '255,225,160' : '255,130,110'},0.9)`;
        ctx.beginPath(); ctx.arc(0, 0, VOICE_R, -Math.PI / 2, -Math.PI / 2 + TAU * this.k); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a);
    // a weathered menhir, broken-shouldered and leaning, with a hollow that lights up once it wakes
    ctx.translate(0, 34); ctx.rotate([-0.1, 0.07, 0.13][this.n]); ctx.scale(this.n === 1 ? -1.12 : 1.12, 1.12);
    const g = ctx.createLinearGradient(-20, -60, 18, 0); g.addColorStop(0, '#6f8ea0'); g.addColorStop(0.45, '#2b4250'); g.addColorStop(1, '#070f16');
    ctx.fillStyle = g; ctx.strokeStyle = `rgba(${col},0.6)`; ctx.lineWidth = 1.1; ctx.lineJoin = 'round';
    const P = [[-19, 6], [-17, -12], [-20, -27], [-15, -44], [-9, -61], [1, -67], [6, -58], [13, -53], [15, -36], [13, -20], [18, -7], [20, 6]];
    ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.stroke();
    // facets and cracks
    ctx.fillStyle = 'rgba(0,6,12,0.35)'; ctx.beginPath(); ctx.moveTo(1, -67); ctx.lineTo(6, -58); ctx.lineTo(13, -53); ctx.lineTo(15, -36); ctx.lineTo(13, -20); ctx.lineTo(18, -7); ctx.lineTo(20, 6); ctx.lineTo(7, 6); ctx.lineTo(9, -22); ctx.lineTo(5, -44); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,8,14,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-20, -27); ctx.lineTo(-11, -23); ctx.lineTo(-13, -14); ctx.moveTo(13, -20); ctx.lineTo(6, -16); ctx.lineTo(8, -7); ctx.stroke();
    // rubble at its foot
    ctx.fillStyle = '#142430'; ctx.beginPath(); ctx.ellipse(-20, 5, 8, 5, 0.2, 0, TAU); ctx.ellipse(19, 6, 10, 5, -0.1, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(${col},${0.2 + live * 0.75})`;
    ctx.beginPath(); ctx.moveTo(-4, -52); ctx.quadraticCurveTo(3, -46, 2, -38 + live * 2); ctx.quadraticCurveTo(-3, -31, -7, -39); ctx.quadraticCurveTo(-8, -47, -4, -52); ctx.fill();
    ctx.strokeStyle = `rgba(${col},${0.3 + live * 0.6})`; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (let i = 0; i <= this.n; i++) { ctx.beginPath(); ctx.moveTo(-9, -25 + i * 7); ctx.quadraticCurveTo(-3, -21 + i * 7, 3, -26 + i * 7); ctx.stroke(); } // one, two or three marks
    ctx.restore(); ctx.globalAlpha = 1;
  }
}

class DrownedStar {
  constructor(x, y) { this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0; this.held = false; this.cd = 0; this.reveal = 0; this.known = false; this.chimeT = 2; this.lightT = 0; this.set = false; this.r = 9; }
  draw(ctx) {
    const { x, t } = this, y = this.y + (this.held ? 0 : Math.sin(t * 1.6) * 4), a = this.held ? 1 : Math.max(this.reveal, this.known ? 0.65 : 0.22);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, '255,215,140', x, y, 85 + Math.sin(t * 2.4) * 8, a * (this.held ? 0.24 : 0.42));
    Glow.draw(ctx, '255,250,230', x, y, 24, a * (this.held ? 0.4 : 0.8));
    ctx.translate(x, y); ctx.rotate(t * 0.35);
    ctx.fillStyle = `rgba(255,246,215,${a})`; ctx.beginPath();
    for (let i = 0; i < 16; i++) { const r = i % 4 === 0 ? 17 : i % 2 === 0 ? 9 : 4.2, b = (i / 16) * TAU; ctx.lineTo(Math.cos(b) * r, Math.sin(b) * r); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
}

const Goals = {
  // which goal a depth has. A run alternates the two; which comes first is random (the date's, on a Daily Dive).
  pick(d, run) {
    if (run.flip === undefined) run.flip = run.daily ? hashStr('goal:' + run.daily) & 1 : Math.random() < 0.5 ? 1 : 0;
    if (d < 3 || d === FINAL_DEPTH) return 'shards';
    if (d < FINAL_DEPTH) return d % 2 ? (((d - 3) / 2 + run.flip) % 2 ? 'star' : 'voices') : 'shards';
    const r = run.daily ? mulberry32(hashStr('goal:' + run.daily + ':' + d))() : Math.random();
    return ['shards', 'voices', 'star'][Math.floor(r * 3)];
  },
  // called last in level setup, so the cave and everything in it stay as they were
  setup(d, run) {
    const lv = G.level, id = G.forceGoal || this.pick(d, run);
    G.goal = { id: 'shards' }; G.stones = []; G.star = null;
    if (id === 'voices') { // each stone stands on the floor below its point
      const drop = (q) => { let y = q.y; while (y < q.y + 420 && !lv.solidWorld(q.x, y + 34)) y += 3; return { x: q.x, y: y > q.y ? y - 3 : y }; };
      const pts = lv.spawnPoints(5, 10, 620, 2, [G.rift, G.player]).map(drop).filter((q) => dist(q.x, q.y, G.rift.x, G.rift.y) > 240 && !lv.solidAt(...lv.tileOf(q.x, q.y))).slice(0, 3); // two spares: a drop can end beside the Rift
      if (pts.length === 3) { G.stones = pts.map((q, i) => new VoiceStone(q.x, q.y, i)); G.goal = { id }; }
    } else if (id === 'star') {
      const [q] = lv.spawnPoints(1, lv.maxDist * 0.3, 1500, 2, [G.rift]);
      if (q) { G.star = new DrownedStar(q.x, q.y); G.goal = { id }; }
    }
    if (G.goal.id === 'shards') return;
    G.required = 0;
    // the goal itself calls hunters, so early on there is one fewer to answer
    if (d <= 5) { const i = G.enemies.findIndex((e) => e.type === 'lurker'); if (i >= 0) G.enemies.splice(i, 1); }
  },
  special() { return !!(G.goal && G.goal.id !== 'shards'); },
  // how far along this depth is, 0..1: the score builds with it
  progress() {
    if (!this.special()) return clamp(G.levelShards / Math.max(1, G.required), 0, 1);
    if (G.star) return G.star.set ? 1 : G.star.held ? 0.8 : G.star.known ? 0.4 : 0;
    return clamp((this.count() + Math.max(0, ...G.stones.map((s) => (s.done ? 0 : s.k)))) / G.stones.length, 0, 1);
  },
  count() { return G.stones.filter((s) => s.done).length; },
  sealed() {
    return !this.special() ? `The Rift is sealed. It needs ${G.required} shards.`
      : G.goal.id === 'voices' ? 'The Rift is sealed. It waits for three voices.' : 'The Rift is sealed. It wants the drowned star.';
  },
  // things worth an arrow at the screen edge and a dot on the map
  marks() {
    if (!this.special()) return [];
    if (G.star) return G.star.known && !G.star.held && !G.star.set ? [{ x: G.star.x, y: G.star.y, col: '255,220,140', size: 10, label: 'STAR' }] : [];
    return G.stones.filter((s) => s.known && !s.done).map((s) => ({ x: s.x, y: s.y, col: '150,225,255', size: 9, label: 'VOICE' }));
  },
  noise(x, y, loud) { if (G.tollMask > 0) return; for (const e of G.enemies) if (e.hear) e.hear(x, y, loud, G, 'goal'); },
  // seen by sonar or your own glow; if you have not found it after a while it calls out by itself
  sense(o, dt, after) {
    const p = G.player, lv = G.level;
    o.t += dt; o.reveal = Math.max(0, o.reveal - dt * 0.25);
    for (const pg of G.pings) if (pg.revealEnts && pg.sweeps(o.x, o.y, 14)) o.reveal = 1;
    if (!p.dead && dist(o.x, o.y, p.x, p.y) < G.run.stats.glowR + 30 && lv.los(p.x, p.y, o.x, o.y)) o.reveal = 1;
    if (!o.known && G.levelTime > after && (o.callT = (o.callT ?? 0) - dt) <= 0) {
      o.callT = 6; o.reveal = 1;
      G.pings.push(new Ping(lv, o.x, o.y, 260, { color: '255,225,170', intensity: 0.7, speed: 360, revealEnts: false, width: 2 }));
      const [pan, v] = G.spatial(o.x, o.y, 2500); Sound.voice(pan, 0.25 + v * 0.4, 1);
    }
    if (o.reveal > 0.5) o.known = true;
  },
  update(dt) {
    if (!this.special()) return;
    if (G.star) this.updateStar(G.star, dt); else for (const s of G.stones) this.updateStone(s, dt);
  },

  updateStone(s, dt) {
    const p = G.player, was = s.known;
    this.sense(s, dt, 45 + s.n * 12);
    if (s.known && !was) G.hint('voice', 'A sleeping voice. Ping beside it to wake it, then stay inside its ring. Hunters will hear.');
    s.inside = !p.dead && dist(p.x, p.y, s.x, s.y) < VOICE_R;
    if (s.done || p.dead) return;
    if (!s.singing) {
      for (const pg of G.pings) if (pg.revealEnts && !pg.quiet && pg.src !== 'voice' && dist(pg.x, pg.y, s.x, s.y) < VOICE_R) { s.singing = true; s.beat = 0; break; }
      if (!s.singing) return;
    }
    s.k = clamp(s.k + (s.inside ? dt : -dt * 0.6) / VOICE_T, 0, 1);
    if (s.k <= 0 && !s.inside) { s.singing = false; return; } // left alone, it falls asleep again
    if ((s.beat -= dt) <= 0) {
      s.beat = 1.3;
      const [pan, v] = G.spatial(s.x, s.y, 1300);
      Sound.voice(pan, 0.3 + v * 0.7, s.n + Math.floor(s.k * 4));
      const pg = new Ping(G.level, s.x, s.y - 30, 230 + s.k * 120, { color: '170,230,255', intensity: 0.6, speed: 420, width: 1.8, revealEnts: s.inside });
      pg.src = 'voice'; G.pings.push(pg);
      this.noise(s.x, s.y, 430);
    }
    if (s.k >= 1) {
      s.done = true; s.singing = false;
      G.run.score += 250; G.popup(s.x, s.y - 44, '+250', '255,225,160', 14, 1.2);
      G.fx.burst(s.x, s.y - 10, 50, 260, 1.1, 3.5, '255,220,150');
      G.stunAround(s.x, s.y - 30, 300, true); // its last note stuns whatever came: a way out
      G.shake(6); Post.kick(0.6); Input.rumble(0.4, 160);
      const n = this.count(); UI.updateHud(true); UI.popShard();
      if (n === G.stones.length) G.openRift(); else { Sound.songDone(); UI.toast(`${['One voice sings', 'Two voices sing'][n - 1]}. ${G.stones.length - n} still asleep.`, 2.6); }
    }
  },

  drop(why) {
    const s = G.star, p = G.player;
    if (!s || !s.held) return;
    s.held = false; s.cd = 0.9; s.vx = p.vx * -0.35; s.vy = p.vy * -0.35;
    if (why === 'hurt') UI.toast('The star slipped away. Go back for it.', 2.2);
    UI.updateHud(true);
  },
  updateStar(s, dt) {
    const p = G.player, lv = G.level, rf = G.rift, was = s.known;
    if (s.set) { s.t += dt; s.x = lerp(s.x, rf.x, Math.min(1, dt * 3)); s.y = lerp(s.y, rf.y, Math.min(1, dt * 3)); return; }
    this.sense(s, dt, 40);
    if (s.known && !was) G.hint('star', 'The drowned star. Swim into it to carry it. It is heavy, bright and never quite silent.');
    s.cd = Math.max(0, s.cd - dt);
    if (s.held) {
      if (p.dead || p.dashT > 0.15) { this.drop('dash'); return; }
      const tx = p.x - Math.cos(p.facing) * 40, ty = p.y - Math.sin(p.facing) * 40, k = Math.min(1, dt * 9);
      s.x = lerp(s.x, tx, k); s.y = lerp(s.y, ty, k);
      if ((s.chimeT -= dt) <= 0) {
        s.chimeT = 3.4; Sound.voice(0, 0.35, 5);
        G.fx.add(s.x, s.y, 0, 0, 0.9, 60, '255,225,160', { ring: true });
        this.noise(s.x, s.y, 270 * G.run.stats.noise);
      }
      if (dist(s.x, s.y, rf.x, rf.y) < 95) {
        s.held = false; s.set = true; G.run.score += 750; G.popup(p.x, p.y - 34, '+750', '255,225,160', 16, 1.4);
        G.fx.burst(rf.x, rf.y, 60, 300, 1.2, 4, '255,220,150'); G.openRift(); UI.toast('The Rift takes the star and opens.', 3); UI.updateHud(true); UI.popShard();
        return;
      }
    } else {
      const f = Math.exp(-2.4 * dt); s.vx *= f; s.vy *= f; s.x += s.vx * dt; s.y += s.vy * dt; lv.collide(s, s.r, 0.3);
      if (!p.dead && s.cd <= 0 && dist(s.x, s.y, p.x, p.y) < 26) {
        s.held = true; s.chimeT = 1.6; s.known = true;
        Sound.voice(0, 0.8, 4); G.fx.burst(s.x, s.y, 30, 180, 0.9, 3, '255,225,160'); UI.updateHud(true);
        if (!s.shown) { s.shown = true; rf.known = true; G.glance = { x: rf.x, y: rf.y, t: 0, dur: 2.2 }; UI.toast('You carry the star. Bring it to the Rift.', 3); }
      }
    }
    if (Math.random() < dt * (s.held ? 14 : 4)) G.fx.add(s.x + rnd(-6, 6), s.y + rnd(-6, 6), rnd(-12, 12), rnd(-26, -4), 1, 1.8, '255,230,170');
    if ((s.lightT -= dt) <= 0 && (s.held || s.known)) { // it lights the cave around it, like a flare that never dies
      s.lightT = 0.12; new Ping(lv, s.x, s.y, s.held ? 230 : 130, { rays: 110, speed: 1e6, intensity: 0.6, visible: false }).update(0.01, lv);
    }
  },
  draw(ctx, view) {
    const vis = (o, m) => o.x > view.x0 - m && o.x < view.x1 + m && o.y > view.y0 - m && o.y < view.y1 + m;
    for (const s of G.stones || []) if (vis(s, 190)) s.draw(ctx);
    if (G.star && vis(G.star, 100)) G.star.draw(ctx);
  },
  hud() { // replaces the shard counter's main line
    const open = G.rift && G.rift.open, opened = open ? ' <span class="open"><b>Rift open</b></span>' : '';
    if (G.goal.id === 'voices') { const n = this.count(); return `<span class="gem gold">♪</span> ${n}<small> / ${G.stones.length}</small>${opened}<span class="bar${open ? ' done' : ''}"><i style="width:${(n / G.stones.length) * 100}%"></i></span>`; }
    const line = G.star.held ? 'Carry it to the Rift' : G.star.shown ? 'Pick up the star' : 'Find the star';
    return `<span class="gem gold">★</span>${open ? opened : `<span class="goal-line">${line}</span>`}`;
  },
};
