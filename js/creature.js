'use strict';
// ── The creature's body language ─────────────────────────────────────────
// Reads the live game and eases a handful of pose values (0..1) towards it; the body, fins,
// feelers and face are all drawn from those. It only ever looks at the game, never changes it,
// so how you play and how a daily dive unfolds are untouched.
const Creature = {
  fresh() { return { t: 0, puff: 0, curl: 0, fear: 0, dash: 0, joy: 0, hurt: 0, sing: 0, weak: 0, turn: 0, gx: 1, gy: 0, look: 0, blink: 0, nextBlink: 2, face: 0, seen: null }; },
  // what it is looking at: a hunter it can see, else something it wants, else where it is going
  gaze(G, p) {
    let best = null, bd = 420, fear = 0;
    for (const e of G.enemies) {
      const after = e.state === 'hunt' || e.state === 'strike' || e.state === 'coil' || e.state === 'windup' || e.state === 'stalk' || e.type === 'warden';
      if (!after || e.stun > 0) continue;
      const d = dist(e.x, e.y, p.x, p.y), seen = e.reveal > 0.15 || d < 130; // never points out something you can't see
      if (d < 460) fear = Math.max(fear, clamp(1.25 - d / 420, 0.25, 1) * (e.state === 'stalk' ? 0.6 : 1));
      if (seen && d < bd) { bd = d; best = e; }
    }
    if (best) return [best, fear];
    bd = 230;
    for (const s of G.shards) if (s.known) { const d = dist(s.x, s.y, p.x, p.y); if (d < bd) { bd = d; best = s; } }
    if (!best && G.star && G.star.known && !G.star.held && dist(G.star.x, G.star.y, p.x, p.y) < 260) best = G.star;
    return [best, fear];
  },
  update(G, p) {
    const q = p.pose || (p.pose = Object.assign(this.fresh(), { t: G.time, face: p.facing })), run = G.run, now = { shards: run.shards, hp: p.hp, pings: run.pings };
    const dt = clamp(G.time - q.t, 0, 0.05); q.t = G.time;
    const to = (k, v, up, down = up) => { q[k] += (v - q[k]) * Math.min(1, dt * (v > q[k] ? up : down)); };
    if (q.seen) {
      if (now.shards > q.seen.shards) q.joy = 1;
      if (now.hp < q.seen.hp) { q.hurt = 1; q.joy = 0; }
      if (now.pings > q.seen.pings) q.sing = 1;
    }
    q.seen = now;
    q.joy = Math.max(0, q.joy - dt * 1.4); q.hurt = Math.max(0, q.hurt - dt * 2); q.sing = Math.max(0, q.sing - dt * 3.6);
    const [at, fear] = this.gaze(G, p), quiet = p.hidden || (p.still || 0) > 0.6;
    to('puff', p.charging ? clamp((p.chargeT - 0.05) / 0.9, 0, 1) : 0, 14, 16);
    to('curl', quiet && !p.charging ? 1 : 0, 3.2, 9);
    to('fear', fear, 9, 1.6);
    to('dash', p.dashT > 0 ? 1 : 0, 26, 7);
    to('weak', p.hp <= 1 && run.stats.maxHp > 1 ? 1 : 0, 2);
    const spin = Math.atan2(Math.sin(p.facing - q.face), Math.cos(p.facing - q.face)); q.face = p.facing;
    to('turn', dt ? clamp(spin / dt / 7, -1, 1) : 0, 12);
    // eyes
    const a = at ? Math.atan2(at.y - p.y, at.x - p.x) - p.facing : 0; to('look', at ? 1 : 0, 8);
    q.gx += (Math.cos(a) - q.gx) * Math.min(1, dt * 12); q.gy += (Math.sin(a) - q.gy) * Math.min(1, dt * 12);
    q.nextBlink -= dt; if (q.nextBlink < 0) { q.blink = 1; q.nextBlink = q.fear > 0.4 ? 5 : 1.8 + 2.6 * Math.abs(Math.sin(G.time * 12.9)); }
    q.blink = Math.max(0, q.blink - dt * 7);
    return q;
  },
  tones(F) {
    if (F.tones) return F.tones;
    const c = F.core.split(',').map(Number), g = F.glow.split(',').map(Number), m = (k, l) => `rgb(${c.map((v, i) => Math.round((v * (1 - l) + g[i] * l) * k)).join(',')})`;
    return (F.tones = [m(0.78, 0.1), m(0.64, 0.35), m(0.42, 0.9)]);
  },
  // drawn at the creature's position, facing +x
  draw(ctx, p, q, F, time) {
    const pace = clamp(p.speedNow / 200, 0, 1), breath = Math.sin(time * (1.6 + q.fear * 6 + pace * 2)) * (0.025 + q.curl * 0.035);
    if (q.fear > 0.35 || q.puff > 0.95) { const k = Math.max(q.fear - 0.35, q.puff > 0.95 ? 0.4 : 0) * 0.9; ctx.translate(Math.sin(time * 71) * k, Math.cos(time * 83) * k); }
    if (q.joy > 0) ctx.rotate(Math.sin(q.joy * 15) * 0.32 * q.joy);
    if (q.sing > 0) ctx.translate(-q.sing * 2.2, 0); // the voice kicks back
    const long = 11.5 * (1 + q.dash * 0.36 + pace * 0.07 - q.puff * 0.03 - q.curl * 0.1 - q.hurt * 0.22 + q.sing * 0.08), wide = 8.6 * (1 - q.dash * 0.27 - pace * 0.05 + q.puff * 0.34 + q.hurt * 0.2 - q.sing * 0.1 + breath), bend = -q.turn * 3.4;
    const fold = clamp(q.curl * 0.85 + q.dash * 0.9 + q.fear * 0.35 - q.puff - q.joy, 0, 1), open = clamp(q.puff + q.joy, 0, 1), beat = Math.sin(p.t * (7 + pace * 5) + q.joy * 24) * (0.1 + pace * 0.24 + q.joy * 0.5) * (1 - fold * 0.8);
    // fins: a broad pair at the shoulder, a small one behind; they fold flat, or fan out
    for (const [ox, len, k] of [[-5.5, 0.62, 0.8], [0, 1, 1]]) for (const s of [-1, 1]) {
      const a = 1.05 + fold * 0.72 - open * 0.42 + beat * k + s * q.turn * 0.22, l = 16 * len * (1 + open * 0.2 - fold * 0.12), tx = ox - Math.cos(a - 0.35) * l * 0.95, ty = s * (wide * 0.5 + Math.sin(Math.PI - a - 0.35) * l * 0.82 * (1 - fold * 0.55));
      ctx.fillStyle = `rgba(${F.glow},${0.42 * k})`; ctx.beginPath(); ctx.moveTo(ox + 4, s * wide * 0.55);
      ctx.quadraticCurveTo(ox + 1, ty * 1.12, tx, ty); ctx.quadraticCurveTo(ox - 6, s * wide * 0.75, ox - 4, s * wide * 0.4); ctx.fill();
      ctx.strokeStyle = `rgba(${F.core},${0.75 * k})`; ctx.lineWidth = 0.7; ctx.beginPath(); // leading edge and one ray
      ctx.moveTo(ox + 4, s * wide * 0.55); ctx.quadraticCurveTo(ox + 1, ty * 1.12, tx, ty); ctx.moveTo(ox, s * wide * 0.5); ctx.quadraticCurveTo(ox - 2, ty * 0.8, (tx + ox) / 2 - 1.5, ty * 0.86); ctx.stroke();
    }
    // feelers: lifted to listen, flat when afraid, streaming when fast
    ctx.strokeStyle = `rgba(${F.core},0.8)`; ctx.fillStyle = `rgba(${F.core},0.95)`; ctx.lineWidth = 0.9;
    for (const s of [-1, 1]) {
      const back = clamp(0.55 + pace * 0.3 + q.dash * 0.5 + q.fear * 0.4 - q.curl * 0.45 - q.puff * 0.3, 0, 1), sway = Math.sin(time * 2.1 + s) * (1.2 + q.curl), ex = long * 0.75 + 4 - back * 17, ey = s * (wide * 0.8 + 5.5 - back * 1.5) + sway - q.turn * 3;
      ctx.beginPath(); ctx.moveTo(long * 0.6, s * wide * 0.5); ctx.quadraticCurveTo(long * 0.8 - back * 3, s * (wide * 0.8 + 4), ex, ey); ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 0.75, 0, TAU); ctx.fill();
    }
    // body: round brow, narrowing to where the tail begins, bowed into a turn
    const gr = ctx.createRadialGradient(long * 0.1, -2, 1, 0, 0, long * 1.05);
    const T = this.tones(F); // below what the bloom pass picks up, or the face drowns in its own light
    gr.addColorStop(0, q.hurt > 0.4 ? '#ffffff' : T[0]); gr.addColorStop(0.5, T[1]); gr.addColorStop(1, T[2]);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(long, 0);
    ctx.bezierCurveTo(long, wide * 1.12, -long * 0.25, wide * 1.2, -long * 0.72, wide * 0.42 + bend); ctx.quadraticCurveTo(-long * 1.02, bend * 1.3, -long * 0.72, -wide * 0.42 + bend);
    ctx.bezierCurveTo(-long * 0.25, -wide * 1.2, long, -wide * 1.12, long, 0); ctx.fill();
    if (q.puff > 0.03) { // the note gathering in its throat
      ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, '255,255,255', -long * 0.15, 0, 5 + q.puff * 6, q.puff * 0.5); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    if (q.weak > 0.05) { ctx.globalAlpha = q.weak * 0.6; ctx.strokeStyle = '#0b2a3c'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-3.5, -1.5); ctx.lineTo(-5, 0.5); ctx.lineTo(-2, 3.4); ctx.stroke(); ctx.globalAlpha = 1; } // a crack that stays until it is mended
    // face
    const happy = q.joy > 0.25, wince = q.hurt > 0.3, lid = clamp(Math.max(q.blink > 0.5 ? 1 : q.blink * 2, q.curl * 0.5, q.puff * 0.55, q.weak * 0.32) - q.fear * 0.5, 0, 1);
    const er = 3 + q.fear * 0.8 - q.weak * 0.15, fx = long * 0.42;
    for (const s of [-1, 1]) {
      const ey = s * wide * (0.44 + q.fear * 0.05);
      if (happy || wince || lid > 0.85) { // closed: an upturned smile of an eye, or a wince
        ctx.strokeStyle = '#06202f'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
        if (wince) { ctx.moveTo(fx - 2, ey - 1.7); ctx.lineTo(fx + 1.6, ey); ctx.lineTo(fx - 2, ey + 1.7); } else if (happy) ctx.arc(fx - 1, ey, 2.3, -1.25, 1.25); else { ctx.moveTo(fx, ey - 2); ctx.lineTo(fx, ey + 2); }
        ctx.stroke(); continue;
      }
      ctx.fillStyle = '#06202f'; ctx.beginPath(); ctx.ellipse(fx, ey, er * (1 - lid * 0.75), er * 1.06, 0, 0, TAU); ctx.fill();
      const g = 0.35 + q.look * 0.65, px = fx + (q.gx * er * 0.55) * g * (1 - lid * 0.7), py = ey + q.gy * er * 0.55 * g; // the glint is the pupil: it shows where it looks
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, er * (0.3 - q.fear * 0.06), 0, TAU); ctx.fill();
    }
    if (q.sing > 0.1 || q.puff > 0.2) { ctx.fillStyle = '#0a3144'; ctx.beginPath(); ctx.ellipse(long * 0.86, 0, 0.7 + q.sing * 1.3, 0.8 + q.sing * 1.9 + q.puff * 0.5, 0, 0, TAU); ctx.fill(); } // mouth: pursed, then open
  },
};
