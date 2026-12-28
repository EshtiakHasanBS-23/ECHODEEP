'use strict';
// ── The hunters' body language ───────────────────────────────────────────
// Lurker, Eel and Shade are drawn from a handful of eased pose values, so you can read a
// hunter's mind before it acts: calm, listening, searching, hunting, about to strike, spent,
// stunned. Like Creature, this only looks at the game and never changes it: senses, movement
// and hit areas live in entities.js and are the same whatever is drawn here.
const Hunters = {
  // target pose per mood. rise: spines/fins up · lid: eyelid down · press: how fast it breathes
  // and beats · pull: drawn back to strike · reach: stretched out in the strike · limp
  LURKER: {
    idle:        { rise: 0.05, lid: 0.45, beat: 0.35, gape: 0.02, pull: 0, reach: 0, limp: 0, lure: 0.85, scan: 0 },
    investigate: { rise: 0.55, lid: 0.0,  beat: 0.8,  gape: 0.14, pull: 0, reach: 0, limp: 0, lure: 1.1,  scan: 0 },
    search:      { rise: 0.35, lid: 0.15, beat: 0.55, gape: 0.08, pull: 0, reach: 0, limp: 0, lure: 1.1,  scan: 1 },
    hunt:        { rise: 0.9,  lid: 0.22, beat: 1.5,  gape: 0.62, pull: 0, reach: 0.15, limp: 0, lure: 1, scan: 0 },
    wind:        { rise: 1.15, lid: 0.0,  beat: 0.5,  gape: 1.35, pull: 1, reach: 0, limp: 0, lure: 1.25, scan: 0 },
    lunge:       { rise: 0.1,  lid: 0.3,  beat: 2,    gape: 1.1,  pull: 0, reach: 1, limp: 0, lure: 1,    scan: 0 },
    recover:     { rise: 0.25, lid: 0.55, beat: 0.4,  gape: 0.42, pull: 0, reach: 0, limp: 0.45, lure: 0.6, scan: 0 },
    retreat:     { rise: 0,    lid: 0.6,  beat: 1.3,  gape: 0,    pull: 0, reach: 0.25, limp: 0, lure: 0.4, scan: 0 },
    stun:        { rise: 0.15, lid: 0.8,  beat: 0.12, gape: 0.3,  pull: 0, reach: 0, limp: 1, lure: 0.25, scan: 0 },
  },
  EEL: {
    patrol: { coil: 0, gape: 0.04, fin: 0.5, eye: 0.45, limp: 0 },
    calm:   { coil: 0, gape: 0,    fin: 0.2, eye: 0.2,  limp: 0.35 },
    coil:   { coil: 1, gape: 0.4,  fin: 1,   eye: 0.95, limp: 0 },
    strike: { coil: 0, gape: 1,    fin: 0.1, eye: 1,    limp: 0 },
    stun:   { coil: 0, gape: 0.2,  fin: 0,   eye: 0.12, limp: 1 },
  },
  // sweep: wingtips forward (+) or back (-) · span · horn: feeding horns reaching out
  SHADE: {
    drift:   { sweep: 0,     span: 1,    flap: 1,   horn: 0.1, eye: 0.22, spots: 0,    limp: 0 },
    stalk:   { sweep: -0.35, span: 0.86, flap: 0.7, horn: 0.5, eye: 0.9,  spots: 0.25, limp: 0 },
    feed:    { sweep: 0.35,  span: 1,    flap: 1.5, horn: 1.3, eye: 0.6,  spots: 0,    limp: 0 },
    windup:  { sweep: 1,     span: 1.28, flap: 0.2, horn: 0.9, eye: 1,    spots: 1,    limp: 0 },
    swoop:   { sweep: -1.25, span: 0.74, flap: 0.3, horn: 0,   eye: 1,    spots: 0.4,  limp: 0 },
    recover: { sweep: -0.2,  span: 0.9,  flap: 0.4, horn: 0,   eye: 0.15, spots: 0,    limp: 0.5 },
    stun:    { sweep: -0.5,  span: 0.7,  flap: 0.1, horn: 0,   eye: 0.08, spots: 0,    limp: 1 },
  },

  mood(e) {
    if (e.stun > 0) return 'stun';
    if (e.type === 'lurker') return e.state === 'hunt' && e.atk ? e.atk : e.state;
    if (e.type === 'eel') return e.state === 'patrol' && e.calm > 0 ? 'calm' : e.state;
    return e.state;
  },
  pose(e, G) {
    const set = e.type === 'lurker' ? this.LURKER : e.type === 'eel' ? this.EEL : this.SHADE;
    const mood = this.mood(e), want = set[mood] || Object.values(set)[0];
    const flip = Math.cos(e.facing || 0) < 0 ? -1 : 1;
    const q = e.pose || (e.pose = { ...want, at: G.time, beatT: 0, gx: 1, gy: 0, flip, seed: (Math.abs(Math.sin(e.x * 12.9 + e.y * 78.2)) * 1000) | 0 });
    const dt = clamp(G.time - q.at, 0, 0.05); q.at = G.time; q.mood = mood;
    // tells and strikes snap into place; everything else settles
    const rate = mood === 'wind' || mood === 'windup' || mood === 'coil' ? 15 : mood === 'lunge' || mood === 'swoop' || mood === 'strike' ? 24 : mood === 'hunt' || mood === 'investigate' || mood === 'stalk' ? 8 : 3.2;
    const k = 1 - Math.exp(-dt * rate);
    for (const n in want) q[n] += (want[n] - q[n]) * k;
    q.flip += (flip - q.flip) * (1 - Math.exp(-dt * 9)); // rolls over instead of snapping upright
    if (q.beat !== undefined) q.beatT += dt * (2 + q.beat * 7);
    // eyes: on what it is after
    const p = G.player, on = mood === 'investigate' || (mood === 'hunt') ? { x: e.tx, y: e.ty } : ['wind', 'lunge', 'coil', 'strike', 'stalk', 'windup', 'swoop'].includes(mood) ? p : mood === 'feed' && e.target ? e.target : null;
    let a = 0; if (on) a = Math.atan2(on.y - e.y, on.x - e.x) - (e.facing || 0); else if (q.scan > 0.3) a = Math.sin(e.t * 2.6) * 1.3 + (Math.sin(e.t * 1.1) > 0 ? 0.5 : -0.5);
    const kk = 1 - Math.exp(-dt * 9); q.gx += (Math.cos(a) - q.gx) * kk; q.gy += (Math.sin(a) - q.gy) * kk;
    return q;
  },

  // curve through the midpoints of a list of points
  curve(ctx, P, move = true) {
    if (move) ctx.moveTo(P[0][0], P[0][1]); else ctx.lineTo(P[0][0], P[0][1]);
    for (let i = 1; i < P.length - 1; i++) ctx.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
    const l = P[P.length - 1]; ctx.lineTo(l[0], l[1]);
  },

  // ── Lurker: an anglerfish, mostly head and mouth. Local space, +x = snout, -y = back. ──
  lurker(ctx, e, q) {
    const stun = e.stun > 0, hot = e.state === 'hunt' && !stun, j = q.gape, T = q.beatT, time = e.t;
    const rim = stun ? '165,205,255' : hot ? '255,96,62' : '255,128,84', flesh = stun ? ['#6d8fc4', '#26375e', '#0a1024'] : hot ? ['#d8543a', '#5c1518', '#14040a'] : ['#b56a48', '#471a1e', '#12050b'];
    // the whole body gathers for the strike and stretches in it
    const hx = 1 - q.pull * 0.13 + q.reach * 0.16, hy = 1 + q.pull * 0.12 - q.reach * 0.13; ctx.translate(-q.pull * 6, 0); ctx.scale(hx, hy);
    if (q.pull > 0.4) ctx.translate(Math.sin(time * 67) * 0.7, Math.cos(time * 59) * 0.7);
    if (q.limp > 0.02) ctx.rotate(Math.sin(time * 1.3) * 0.1 * q.limp + 0.22 * q.limp * q.limp);
    const amp = (0.05 + Math.min(1.4, q.beat) * 0.09) * (1 - q.limp * 0.7), breath = Math.sin(time * (1.5 + q.beat * 3)) * (0.5 + q.limp);
    const bend = (x) => (x < 2 ? Math.sin(T - x * 0.1) * (2 - x) * amp + q.pull * (2 - x) * 0.12 : 0);
    const P = (x, y) => [x, y + bend(x)];
    const uLip = [21, -4 - j * 6], lLip = [25 - j * 3, 3 + j * 10], corner = [5, 4 + j * 1.5];
    const back = [uLip, [19, -12 - j * 3], [9, -20 - j], [-6, -20.5], [-18, -13], [-27, -5.5], P(-33, -2)].map((v, i) => (i > 1 && i < 6 ? P(...v) : v));
    const belly = [P(-33, 2), P(-25, 7), P(-13, 14.5 + breath), P(-1, 18.5 + breath + j), [11, 18 + j * 3], [21, 13 + j * 9], lLip];
    const body = () => { ctx.beginPath(); this.curve(ctx, back); this.curve(ctx, belly, false); ctx.quadraticCurveTo(13, 7 + j * 4, corner[0], corner[1]); ctx.quadraticCurveTo(12, 0 - j * 2, uLip[0], uLip[1]); ctx.closePath(); };

    // tail: five torn rays
    const [rx, ry] = P(-32, 0), tw = Math.sin(T + 3.4) * (2 + q.beat * 5) * (1 - q.limp * 0.7) + q.pull * 7, fan = 0.75 + q.rise * 0.25 - q.reach * 0.3;
    const tips = [[-17, -15], [-15, -7.5], [-12, 0], [-15, 7.5], [-17, 15]].map(([x, y]) => [rx + x, ry + y * fan + tw]);
    const fin = (g0) => { const g = ctx.createLinearGradient(rx, 0, rx - 18, 0); g.addColorStop(0, g0); g.addColorStop(1, `rgba(${rim},0.06)`); return g; };
    ctx.fillStyle = fin(flesh[1]); ctx.strokeStyle = `rgba(${rim},0.4)`; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(rx + 2, ry - 2.5); ctx.quadraticCurveTo(rx - 7, ry - 6 * fan, tips[0][0], tips[0][1]);
    for (let i = 1; i < 5; i++) ctx.quadraticCurveTo((tips[i - 1][0] + tips[i][0]) / 2 + 6, (tips[i - 1][1] + tips[i][1]) / 2, tips[i][0], tips[i][1]);
    ctx.quadraticCurveTo(rx - 7, ry + 6 * fan, rx + 2, ry + 2.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (const [x, y] of tips) { ctx.moveTo(rx, ry); ctx.lineTo(x, y); } ctx.stroke();

    // dorsal fin: spines that lie flat when calm and stand up with its temper
    const spines = []; for (let i = 0; i < 6; i++) { const x = 3 - i * 4.6, [bx, by] = P(x, -20.3 + Math.max(0, i - 2) * 1.7), a = Math.PI * (0.94 - Math.min(1.1, q.rise) * (0.36 - i * 0.03)) , L = (13 - Math.abs(i - 1.5) * 1.6) * (0.75 + q.rise * 0.35), w = Math.sin(time * 2.4 + i) * (0.4 + q.limp); spines.push([bx, by, bx + Math.cos(a) * L, by - Math.sin(a) * L + w]); }
    ctx.beginPath(); ctx.moveTo(spines[0][0], spines[0][1]); ctx.lineTo(spines[0][2], spines[0][3]);
    for (let i = 1; i < 6; i++) { const a = spines[i - 1], b = spines[i]; ctx.quadraticCurveTo((a[0] + a[2] + b[0] + b[2]) / 4, (a[1] + a[3] + b[1] + b[3]) / 4, b[2], b[3]); }
    ctx.lineTo(spines[5][0], spines[5][1]); ctx.closePath(); ctx.fillStyle = `rgba(${rim},${(0.12 + q.rise * 0.14).toFixed(2)})`; ctx.fill();
    ctx.strokeStyle = `rgba(${rim},0.75)`; ctx.lineWidth = 0.9; ctx.beginPath(); for (const s of spines) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); } ctx.stroke();

    // inside of the mouth, behind the jaws
    const throat = ctx.createRadialGradient(corner[0] + 3, corner[1], 0, corner[0] + 3, corner[1], 20);
    throat.addColorStop(0, stun ? '#182540' : '#5a0d10'); throat.addColorStop(1, '#090205');
    ctx.fillStyle = throat; ctx.beginPath(); ctx.moveTo(uLip[0] - 1, uLip[1]); ctx.lineTo(corner[0] - 2, corner[1]); ctx.lineTo(lLip[0] - 1, lLip[1]); ctx.quadraticCurveTo(15 + j, (uLip[1] + lLip[1]) / 2, uLip[0] - 1, uLip[1]); ctx.fill();

    // flesh: lit from the brow by its own lure, falling to black at the belly
    body(); const g = ctx.createRadialGradient(17, -20, 2, 3, -4, 42); g.addColorStop(0, flesh[0]); g.addColorStop(0.38, flesh[1]); g.addColorStop(1, flesh[2]); ctx.fillStyle = g; ctx.fill();
    ctx.save(); body(); ctx.clip();
    // warts and folds
    let s = q.seed; const r = () => ((s = (s * 16807 + 11) % 2147483647) % 1000) / 1000;
    for (let i = 0; i < 15; i++) { const [x, y] = P(-25 + r() * 42, -17 + r() * 31), z = 0.7 + r() * 1.7; ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x, y, z, 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(${rim},0.2)`; ctx.beginPath(); ctx.arc(x + z * 0.3, y - z * 0.4, z * 0.45, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.3; ctx.beginPath(); // gills, working as it breathes
    for (let i = 0; i < 3; i++) { const [x, y] = P(-4 - i * 4, -4), o = 1.5 + breath * 0.8; ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 3 - o, y + 6, x + 0.5, y + 12 - i); } ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(corner[0] - 1, corner[1] - 5); ctx.quadraticCurveTo(corner[0] - 5, corner[1] + 2, corner[0], corner[1] + 8 + j * 3); ctx.stroke(); // cheek fold
    ctx.restore();
    // rim: bright along the back where the lure falls, almost lost below
    const rg = ctx.createLinearGradient(24, 0, -34, 0); rg.addColorStop(0, `rgba(${rim},1)`); rg.addColorStop(1, `rgba(${rim},0.45)`);
    ctx.strokeStyle = rg; ctx.lineWidth = 1.5; ctx.beginPath(); this.curve(ctx, back); ctx.stroke();
    ctx.strokeStyle = `rgba(${rim},0.5)`; ctx.lineWidth = 1; ctx.beginPath(); this.curve(ctx, belly); ctx.stroke();
    ctx.strokeStyle = `rgba(${rim},0.65)`; ctx.beginPath(); ctx.moveTo(lLip[0], lLip[1]); ctx.quadraticCurveTo(13, 7 + j * 4, corner[0], corner[1]); ctx.quadraticCurveTo(12, 0 - j * 2, uLip[0], uLip[1]); ctx.stroke();

    // teeth: uneven curved needles that cross outside the lips when it shuts
    ctx.fillStyle = stun ? 'rgba(205,225,255,0.92)' : 'rgba(250,232,210,0.95)';
    const LOW = [6.5, 9.5, 5.5, 8, 4.5, 3], UP = [7, 4, 8, 5, 3.2]; ctx.beginPath();
    const tooth = (x, y, L, up) => { ctx.moveTo(x + 0.95, y); ctx.quadraticCurveTo(x + 0.7, y + up * L * 0.6, x - 1.2, y + up * L); ctx.quadraticCurveTo(x - 0.7, y + up * L * 0.5, x - 0.95, y); ctx.closePath(); };
    const on = (A, c, B, u) => [(1 - u) * (1 - u) * A[0] + 2 * u * (1 - u) * c[0] + u * u * B[0], (1 - u) * (1 - u) * A[1] + 2 * u * (1 - u) * c[1] + u * u * B[1]];
    LOW.forEach((L, i) => tooth(...on(lLip, [13, 7 + j * 4], corner, 0.05 + i * 0.145), L * (0.85 + j * 0.15), -1));
    UP.forEach((L, i) => tooth(...on(uLip, [12, -j * 2], corner, 0.07 + i * 0.16), L * (0.85 + j * 0.15), 1));
    ctx.fill();

    // pectoral fin: sculls when calm, flares before the strike, pins back in it
    const fb = Math.sin(T * 0.8) * 0.35 * (1 - q.limp * 0.6) - q.pull * 0.7 + q.reach * 0.7 + q.limp * 0.3;
    ctx.save(); ctx.translate(-3, 9); ctx.rotate(0.35 - fb); ctx.fillStyle = `rgba(${rim},0.2)`; ctx.strokeStyle = `rgba(${rim},0.6)`; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(-9, -1, -15, 4); ctx.quadraticCurveTo(-11, 5, -12, 9); ctx.quadraticCurveTo(-8, 7, -6, 10); ctx.quadraticCurveTo(-3, 6, 0, 3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();

    // eye: slit pupil on its target, heavy lid, brow drawn down in anger
    const ex = 10, ey = -10.5 - j * 1.5, er = 4.4 + (q.mood === 'investigate' || q.mood === 'wind' ? 0.6 : 0), L = Math.hypot(q.gx, q.gy) || 1, lx = (q.gx / L) * 1.3, ly = (q.gy / L) * 1.3 * (q.flip < 0 ? -1 : 1);
    ctx.fillStyle = '#050104'; ctx.beginPath(); ctx.arc(ex, ey, er + 1.1, 0, TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.clip();
    const ig = ctx.createRadialGradient(ex + lx, ey + ly, 0.4, ex, ey, er), ic = stun ? ['#dcebff', '#5b7fb8'] : hot ? ['#ffd0a0', '#ff3a1e'] : ['#fff0b8', '#e08a2c']; ig.addColorStop(0, ic[0]); ig.addColorStop(0.55, ic[1]); ig.addColorStop(1, '#2a0806');
    ctx.fillStyle = ig; ctx.fillRect(ex - 6, ey - 6, 12, 12);
    ctx.fillStyle = '#080205'; ctx.beginPath(); ctx.ellipse(ex + lx, ey + ly, stun ? 0.6 : hot ? 0.8 : 1.5 - q.lid * 0.5, 3.1, 0, 0, TAU); ctx.fill();
    const lidY = ey - er + q.lid * er * 1.9; ctx.fillStyle = flesh[1]; ctx.beginPath(); ctx.moveTo(ex - 7, ey - 7); ctx.lineTo(ex + 7, ey - 7); ctx.lineTo(ex + 7, lidY + (hot ? 1.6 : 0)); ctx.quadraticCurveTo(ex, lidY + 1, ex - 7, lidY - (hot ? 1 : 0)); ctx.fill();
    ctx.restore();
    if (!stun) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(ex + 1.6, ey - 1.2 + q.lid * 1.6, 0.75, 0, TAU); ctx.fill(); }
    // lights along the flank: a slow wave when calm, racing when it hunts, out when stunned
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { const [x, y] = P(-1 - i * 5, 9.5 - i * 1.1), pu = 0.5 + 0.5 * Math.sin(time * (1.5 + q.beat * 5) - i * 0.9); ctx.fillStyle = `rgba(${stun ? '150,200,255' : '255,165,85'},${((0.2 + pu * 0.65) * (1 - q.limp * 0.75)).toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, 0.9 + pu * 0.6, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  },

  // ── Eel: the drawn spine is posed from the real one; the head never leaves it ──
  spine(e, q) {
    const B = e.body, n = B.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = B[Math.max(0, i - 1)], b = B[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l, u = i / (n - 1);
      // coiled: the body gathers into tight curves behind the head, tail tip rattling.
      // The first four links are where it hurts you, so those are drawn exactly where they are.
      const pullIn = q.coil * Math.max(0, u - 0.2) * 0.45, wave = Math.sin(i * 1.05 + e.t * 1.5) * q.coil * 11 * clamp((i - 3) / 3, 0, 1) * (1 - u * 0.4), rat = q.coil * Math.max(0, u - 0.7) * Math.sin(e.t * 70 + i) * 9, sag = q.limp * Math.sin(u * Math.PI) * 6;
      out.push({ x: B[i].x + (B[0].x - B[i].x) * pullIn + nx * (wave + rat), y: B[i].y + (B[0].y - B[i].y) * pullIn + ny * (wave + rat) + sag });
    }
    return out;
  },
  eel(ctx, e, q, G) {
    const stun = e.stun > 0, S = this.spine(e, q), n = S.length, h = S[0], ang = Math.atan2(e.body[0].y - e.body[2].y, e.body[0].x - e.body[2].x), a = e.reveal, rim = stun ? '170,205,255' : '165,255,150', eye = stun ? '150,190,255' : q.mood === 'strike' || q.mood === 'coil' ? '225,255,120' : '140,255,160';
    // its eyes are always there in the dark; how bright they burn is the first warning
    const flick = q.mood === 'coil' ? 0.8 + 0.2 * Math.sin(e.t * 37) : 1;
    ctx.globalCompositeOperation = 'lighter';
    if (q.coil > 0.05) Glow.draw(ctx, '140,255,160', h.x, h.y, 34 + q.coil * 14 + Math.sin(e.t * 41) * 3, 0.32 * q.coil);
    for (const s of [-1, 1]) Glow.draw(ctx, eye, h.x + Math.cos(ang + s * 0.6) * 6, h.y + Math.sin(ang + s * 0.6) * 6, 6 + q.eye * 3, (q.eye * 0.9 + Math.sin(e.t * 3) * 0.08) * flick);
    ctx.globalCompositeOperation = 'source-over';
    if (a < 0.02) return;
    ctx.globalAlpha = a;
    const side = (k, extra, ph) => { const o = []; for (let i = 1; i < n; i++) { const p0 = S[i - 1], p1 = S[Math.min(n - 1, i + 1)], an = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI / 2, u = i / (n - 1), w = 7.6 * Math.pow(1 - u, 0.62) * (0.86 + 0.14 * Math.min(1, i / 3)) + 0.6 + (extra && i > 2 ? extra * Math.sin(u * Math.PI) * (1 + 0.35 * Math.sin(e.t * 8 - i * 0.8 + ph)) : 0); o.push([S[i].x + Math.cos(an) * w * k, S[i].y + Math.sin(an) * w * k]); } return o; };
    // one fin along the back, one below: spread when roused, flat in the strike
    const L = side(1, 0, 0), R = side(-1, 0, 0), fin = 2 + q.fin * 7;
    for (const [k, ph] of [[1, 0], [-1, 1.4]]) { const F = side(k, fin, ph), I = k > 0 ? L : R; ctx.beginPath(); this.curve(ctx, F); for (let i = I.length - 1; i >= 0; i--) ctx.lineTo(I[i][0], I[i][1]); ctx.closePath(); ctx.fillStyle = `rgba(${rim},0.13)`; ctx.fill(); ctx.strokeStyle = `rgba(${rim},0.38)`; ctx.lineWidth = 0.8; ctx.beginPath(); this.curve(ctx, F); for (let i = 3; i < F.length - 1; i += 1) { ctx.moveTo(I[i][0], I[i][1]); ctx.lineTo(F[i][0], F[i][1]); } ctx.stroke(); }
    const bodyPath = () => { ctx.beginPath(); this.curve(ctx, L); this.curve(ctx, R.slice().reverse(), false); ctx.closePath(); };
    bodyPath(); const T = S[n - 1], g = ctx.createLinearGradient(h.x, h.y, T.x + 0.01, T.y); g.addColorStop(0, stun ? '#3f5a86' : '#24683a'); g.addColorStop(0.5, stun ? '#22365a' : '#123f26'); g.addColorStop(1, '#06170f'); ctx.fillStyle = g; ctx.fill();
    ctx.save(); bodyPath(); ctx.clip(); ctx.lineCap = 'round'; // dark saddles and a pale back
    for (let i = 3; i < n - 1; i += 2) { const A = L[i - 1], C = R[i - 1]; ctx.strokeStyle = 'rgba(0,12,6,0.42)'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo((A[0] + C[0]) / 2, (A[1] + C[1]) / 2); ctx.stroke(); }
    ctx.restore(); ctx.lineCap = 'butt';
    ctx.strokeStyle = `rgba(${rim},0.85)`; ctx.lineWidth = 1.2; ctx.beginPath(); this.curve(ctx, L); ctx.stroke(); ctx.strokeStyle = `rgba(${rim},0.5)`; ctx.beginPath(); this.curve(ctx, R); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 3; i < n - 1; i++) { const pu = 0.5 + 0.5 * Math.sin(e.t * (3 + q.eye * 9) - i * 0.7), z = (1.5 - i / n) * (0.75 + pu * 0.4); ctx.fillStyle = `rgba(${stun ? '160,200,255' : '190,255,170'},${((0.18 + q.eye * 0.35 + pu * 0.35) * (1 - q.limp * 0.7)).toFixed(2)})`; ctx.beginPath(); ctx.arc(S[i].x, S[i].y, z, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    // head: a flat wedge that splits when it strikes
    const m = q.gape; ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(ang);
    if (m > 0.1) { ctx.fillStyle = '#19050a'; ctx.beginPath(); ctx.moveTo(1, 0); ctx.lineTo(13, -4 - m * 5); ctx.lineTo(13, 4 + m * 5); ctx.closePath(); ctx.fill(); }
    for (const k of [-1, 1]) {
      ctx.save(); ctx.rotate(k * m * 0.42);
      const hg = ctx.createLinearGradient(-8, 0, 15, 0); hg.addColorStop(0, stun ? '#3f5a86' : '#24683a'); hg.addColorStop(1, stun ? '#6c8dc0' : '#3f9a55'); ctx.fillStyle = hg; ctx.strokeStyle = `rgba(${rim},0.9)`; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-8, k * 6.6); ctx.quadraticCurveTo(0, k * 9.4, 8, k * 5.6); ctx.quadraticCurveTo(15, k * 3.4, 16, k * 0.6); ctx.lineTo(0, k * 0.2); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-8, k * 6.6); ctx.quadraticCurveTo(0, k * 9.4, 8, k * 5.6); ctx.quadraticCurveTo(15, k * 3.4, 16, k * 0.6); if (m > 0.1) ctx.lineTo(1, k * 0.2); ctx.stroke();
      if (m > 0.15) { ctx.fillStyle = 'rgba(235,255,225,0.92)'; ctx.beginPath(); for (let i = 0; i < 4; i++) { const x = 14.5 - i * 3; ctx.moveTo(x + 0.8, k * 0.5); ctx.lineTo(x - 0.4, -k * (2.8 - i * 0.35) * Math.min(1, m * 1.4)); ctx.lineTo(x - 0.8, k * 0.5); } ctx.fill(); }
      ctx.restore();
      ctx.save(); ctx.translate(Math.cos(0.6) * 6, k * Math.sin(0.6) * 6 * (1 + m * 0.3)); ctx.fillStyle = '#03110a'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(${eye},${(0.45 + q.eye * 0.55).toFixed(2)})`; ctx.beginPath(); ctx.ellipse(0, 0, 1.9, 0.5 + q.eye * 1.3, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  },

  // ── Shade: a manta that is a hole in the light; only its edge gives it away ──
  shade(ctx, e, q) {
    const stun = e.stun > 0, t = e.t, a = e.reveal, col = stun ? '160,200,255' : '172,124,255', windup = q.mood === 'windup';
    const dk = ctx.createRadialGradient(e.x, e.y, 10, e.x, e.y, 70 + q.spots * 14); dk.addColorStop(0, `rgba(0,0,0,${(0.55 + q.spots * 0.15).toFixed(2)})`); dk.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dk; ctx.beginPath(); ctx.arc(e.x, e.y, 70 + q.spots * 14, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.facing);
    if (windup) ctx.translate(-4 * q.spots + Math.sin(t * 61) * 0.6, Math.cos(t * 53) * 0.6); // rears back, trembling
    if (q.limp > 0.02) ctx.rotate(Math.sin(t * 1.1) * 0.12 * q.limp);
    const beat = Math.sin(t * 3), wing = (34 + beat * 5 * q.flap) * q.span, tx = -5 + q.sweep * 17 - Math.abs(beat) * 3 * q.flap, wav = t * 4;
    const rip = (o) => Math.sin(wav - o) * 2.6 * (1 - q.limp * 0.5);
    const half = (k) => { // nose → tip → tail root, one side
      ctx.bezierCurveTo(15, k * 13, tx + 13, k * wing * 0.62, tx, k * wing); // leading edge
      ctx.bezierCurveTo(tx - 7, k * wing * 0.8 + rip(0), -13 + q.sweep * 3, k * (wing * 0.5) + rip(0.8), -14, k * 13 + rip(1.6)); // trailing edge, rippling
      ctx.quadraticCurveTo(-19, k * 8, -27, k * 1.6);
    };
    const wings = () => { ctx.beginPath(); ctx.moveTo(21, 0); ctx.lineTo(19, 5); half(1); ctx.lineTo(-27, -1.6); ctx.moveTo(21, 0); ctx.lineTo(19, -5); half(-1); ctx.lineTo(-27, 1.6); };
    const tail = () => { ctx.beginPath(); ctx.moveTo(-26, 0); for (let k = 1; k <= 9; k++) ctx.lineTo(-26 - k * 6, Math.sin(wav * 0.8 - k * 0.6) * k * 0.9 * (1 - q.limp * 0.5) + q.limp * k * 0.9); };
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 2.4; tail(); ctx.stroke();
    // feeding horns: tucked when it drifts, reaching for light
    const horns = () => { ctx.beginPath(); for (const k of [-1, 1]) { ctx.moveTo(17, k * 7); ctx.quadraticCurveTo(24 + q.horn * 7, k * (8 + q.horn * 5), 26 + q.horn * 9, k * (3.5 + q.horn * 3)); ctx.quadraticCurveTo(23 + q.horn * 4, k * (5 + q.horn), 20, k * 2.5); } };
    wings(); ctx.fillStyle = 'rgba(0,0,0,0.93)'; ctx.fill(); horns(); ctx.fill();
    if (a > 0.02) {
      ctx.globalAlpha = a;
      ctx.save(); wings(); ctx.clip();
      const mg = ctx.createRadialGradient(4, 0, 4, 0, 0, 44); mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.55, `rgba(${col},0.05)`); mg.addColorStop(1, `rgba(${col},0.24)`); ctx.fillStyle = mg; ctx.fillRect(-50, -60, 100, 120);
      ctx.strokeStyle = `rgba(${col},0.24)`; ctx.lineWidth = 0.9; ctx.beginPath(); // cartilage fanning into the wing
      for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const u = i / 5; ctx.moveTo(8 - i * 3, k * 5); ctx.quadraticCurveTo(tx * 0.4 + 6 - i * 4, k * wing * 0.42, tx + 4 - u * 13, k * wing * (0.93 - u * 0.42)); } ctx.stroke();
      ctx.strokeStyle = `rgba(${col},0.4)`; ctx.beginPath(); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { ctx.moveTo(8 - i * 4, k * 5.5); ctx.lineTo(6.5 - i * 4, k * 9); } ctx.stroke(); // gill slits
      ctx.restore();
      ctx.strokeStyle = `rgba(${col},0.92)`; ctx.lineWidth = 1.5; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(19, k * 5); half(k); ctx.stroke(); }
      ctx.lineWidth = 1.2; horns(); ctx.stroke();
      ctx.strokeStyle = `rgba(${col},0.45)`; ctx.lineWidth = 1; tail(); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'butt'; ctx.globalCompositeOperation = 'lighter';
    // false eyes open on the wings as it rears up: the warning you can read across a cave
    if (q.spots > 0.3) for (const k of [-1, 1]) { const v = (q.spots - 0.3) / 0.7, x = tx * 0.45 - 1, y = k * wing * 0.5; Glow.draw(ctx, '190,120,255', x, y, 15, 0.5 * v * a); ctx.strokeStyle = `rgba(215,175,255,${(0.9 * v * a).toFixed(2)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(x, y, 5.5, 5.5 * v, 0, 0, TAU); ctx.stroke(); ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.ellipse(x, y, 1.4, 4 * v, 0, 0, TAU); ctx.fill(); }
    for (const k of [-1, 1]) Glow.draw(ctx, '205,175,255', 15, k * 7, 4 + q.eye * 2.5, q.eye);
    ctx.globalCompositeOperation = 'source-over'; ctx.restore(); ctx.globalAlpha = 1;
  },
};
