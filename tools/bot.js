// Balance bot: plays full runs inside the real game code (fast, synchronous
// simulation — no rendering) and reports depth reached, damage sources,
// time per depth and stuck situations. Usage: node bot.js [runs]
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const RUNS = +process.argv[2] || 8;
const USE_FLARES = process.argv.includes('flares');
const BLIND = process.argv.includes('blind');
const WITH = (process.argv.find((a) => a.startsWith('with=')) || 'with=').slice(5).split(',').filter(Boolean); // start with these mutations, to compare builds
const FROM = +(process.argv.find((a) => a.startsWith('from=')) || 'from=1').slice(5); // start at this depth, to compare late caves
const GENTLE = process.argv.includes('gentle'); // only knows what it has revealed; must explore

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + '\n' + e.stack));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const results = [];
  for (let r = 0; r < RUNS; r++) {
    const res = await page.evaluate(([USE_FLARES, BLIND, GENTLE, WITH, FROM]) => {
      G.settings.difficulty = GENTLE ? 'gentle' : 'standard';
      G.closeCalls = 0; const cc = G.closeCall.bind(G); G.closeCall = (s) => { G.closeCalls++; cc(s); };
      const DT = 1 / 60;
      G.newRun(); G.flaresThrown = 0; if (FROM > 1) G.startDepth(FROM);
      G.settings.hints = false;
      for (const id of WITH) { const u = UPGRADES.find((x) => x.id === id); G.run.taken[id] = 1; u.apply(G.run.stats, G); }
      const out = { depthTimes: [], hits: {}, stuck: 0, died: false, depth: 1, won: false };
      const origDamage = G.damage.bind(G);
      G.damage = (src) => { if (G.player.inv <= 0 && !G.player.dead) out.hits[src.type] = (out.hits[src.type] || 0) + 1; origDamage(src); };
      let shadeT = 0, field = null, fieldKey = '', pingT = 1, chargeHold = 0, t = 0, depthT = 0, lastProg = 0, lastPos = [0, 0];
      while (t < 60 * 25) {
        if (G.state === 'descending') { G.updateDescend(1 / 60); continue; }
        if (G.state === 'upgrade') {
          out.depthTimes.push(Math.round(depthT)); depthT = 0;
          const c = G.rollUpgrades(); G.chooseUpgrade(c[Math.floor(Math.random() * c.length)]);
          field = null; fieldKey = '';
          (out.goals = out.goals || []).push(G.goal ? G.goal.id : 'shards'); continue;
        }
        if (G.state === 'win') { out.won = true; out.depthTimes.push(Math.round(depthT)); break; }
        if (G.state === 'dead') { out.died = true; break; }
        if (G.state !== 'play') break;
        const p = G.player, lv = G.level;
        // choose target
        let tgt;
        if (!BLIND) {
          if (!G.rift.open && G.shards.length) {
            let best = 1e9;
            for (const s of G.shards) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < best) { best = d; tgt = s; } }
          } else tgt = G.rift;
        } else {
          // human-like: go to known shards / open rift; otherwise explore the nearest unvisited area
          const C = 8 * lv.S, cw = Math.ceil(lv.W * lv.S / C), ch = Math.ceil(lv.H * lv.S / C);
          if (!G.__vis || G.__visLv !== lv) { G.__vis = new Uint8Array(cw * ch); G.__visLv = lv; G.__exp = null; }
          const ci = Math.floor(p.x / C), cj = Math.floor(p.y / C);
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = ci + di, bb = cj + dj; if (a >= 0 && bb >= 0 && a < cw && bb < ch) G.__vis[bb * cw + a] = 1; }
          if (G.rift.open && G.rift.known) tgt = G.rift;
          else {
            let best = 1e9;
            for (const s of G.shards) if (s.known) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < best) { best = d; tgt = s; } }
          }
          if (!tgt) {
            const e = G.__exp;
            if (!e || G.__vis[e.c] || (G.__expT = (G.__expT || 0) + DT) > 14) {
              G.__expT = 0; G.__exp = null;
              let best = 1e9;
              for (let c = 0; c < cw * ch; c++) {
                if (G.__vis[c]) continue;
                const x = (c % cw + 0.5) * C, y = (Math.floor(c / cw) + 0.5) * C;
                const [ti, tj] = lv.tileOf(x, y);
                if (lv.solidAt(ti, tj) || lv.dist[tj * lv.W + ti] < 0) continue;
                const d = Math.hypot(x - p.x, y - p.y) + Math.random() * 200;
                if (d < best) { best = d; G.__exp = { x, y, c }; }
              }
            }
            tgt = G.__exp || G.rift;
          }
        }
        // depth goals: hold a woken stone's ring; fetch the star, then take it to the Rift
        let hold = false;
        if (typeof Goals !== 'undefined' && Goals.special() && !G.rift.open) {
          const D = (o) => Math.hypot(o.x - p.x, o.y - p.y);
          if (G.star) { if (G.star.held) tgt = G.rift; else if (G.star.known || !BLIND) tgt = G.star; else if (tgt === G.rift) tgt = G.__exp || tgt; }
          else {
            const s = G.stones.filter((q) => !q.done && (q.known || !BLIND)).sort((a, c) => D(a) - D(c))[0];
            if (s) { tgt = s; hold = D(s) < 90; if (hold && !s.singing && !p.charging) pingT = Math.min(pingT, 0); }
          }
        }
        const key = tgt ? Math.round(tgt.x) + ',' + Math.round(tgt.y) : '';
        if (key !== fieldKey && tgt) { field = lv.flow(tgt.x, tgt.y); fieldKey = key; }
        let [dx, dy] = field ? lv.flowDir(field, p.x, p.y) : [0, 0];
        // threats
        let threat = null, td = 1e9;
        for (const e of G.enemies) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (e.type === 'drifter' && d < 70) { dx += (p.x - e.x) / d * 1.2; dy += (p.y - e.y) / d * 1.2; }
          if (((e.type === 'lurker' && e.state === 'hunt') || (e.type === 'eel' && e.state === 'strike')) && d < td && e.stun <= 0) { td = d; threat = e; }
        }
        // eels: slow down when one is near
        let slow = G.enemies.some((e) => e.type === 'eel' && Math.hypot(e.x - p.x, e.y - p.y) < 320 && e.state === 'patrol');
        // Shades: a human only reacts to one they can see (lit by a ping, or close enough to
        // spot against its own violet rim), and only after a reaction delay
        const shadeSeen = G.enemies.some((e) => e.type === 'shade' && (e.state === 'stalk' || e.state === 'windup') && (e.reveal > 0.2 || Math.hypot(e.x - p.x, e.y - p.y) < 140) && Math.hypot(e.x - p.x, e.y - p.y) < 360);
        shadeT = shadeSeen ? shadeT + DT : 0;
        const freeze = G.enemies.some((e) => e.type === 'eel' && e.state === 'coil') || shadeT > 0.35;
        const keys = Input.keys; for (const k in keys) keys[k] = false;
        Input.pressed = {};
        if (threat && td < 130 && p.pingCd <= 0 && !p.charging && threat.type === 'lurker' && !threat.atk && Math.random() < 0.02) { chargeHold = 1.05; }
        if (chargeHold > 0) {
          chargeHold -= DT;
          if (!p.charging) Input.pressed.Space = true;
          keys.Space = chargeHold > 0;
        } else {
          pingT -= DT;
          if (pingT <= 0 && p.pingCd <= 0) { pingT = 2.2 + Math.random(); Input.pressed.Space = true; keys.Space = true; }
          if (threat && threat.atk === 'wind' && threat.atkT < 0.15 && p.dashCd <= 0) {
            // sidestep perpendicular to the lunge
            Input.pressed.ShiftLeft = true; dx = -Math.sin(threat.facing); dy = Math.cos(threat.facing);
            if (dx * (p.x - threat.x) + dy * (p.y - threat.y) < 0) { dx = -dx; dy = -dy; }
          } else if (threat && threat.type === 'eel' && td < 110 && p.dashCd <= 0) { Input.pressed.ShiftLeft = true; dx = p.x - threat.x; dy = p.y - threat.y; }
        }
        // decoy: when a lurker is coming for us, throw a flare behind us
        const chaser = G.enemies.find((e) => e.type === 'lurker' && (e.state === 'investigate' || e.state === 'hunt') && Math.hypot(e.x - p.x, e.y - p.y) < 600 && !e.atk);
        if (USE_FLARES && chaser && G.flaresLeft > 0 && !G.flares.length) {
          const z = G.zoom * (G.zoomMul || 1);
          const wx = p.x - dx * 260 + (chaser.x - p.x) * 0.3, wy = p.y - dy * 260 + (chaser.y - p.y) * 0.3;
          Input.mouse.used = true; Input.mouse.x = (wx - G.cam.x) * z + G.w / 2; Input.mouse.y = (wy - G.cam.y) * z + G.h / 2;
          Input.pressed.KeyF = true; G.flaresThrown = (G.flaresThrown || 0) + 1;
        }
        const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const move = !freeze && !(hold && !threat) && (!slow || Math.hypot(p.vx, p.vy) < 110);
        if (move) {
          if (dx > 0.35) keys.KeyD = true; if (dx < -0.35) keys.KeyA = true;
          if (dy > 0.35) keys.KeyS = true; if (dy < -0.35) keys.KeyW = true;
        }
        G.time += DT; G.update(DT); // advance the clock like frame() does (hiding and timers depend on it)
        t += DT; depthT += DT;
        // stuck detection
        if (t - lastProg > 8) {
          if (Math.hypot(p.x - lastPos[0], p.y - lastPos[1]) < 30) {
            out.stuck++;
            if (out.stuck === 4) {
              const [ti, tj] = lv.tileOf(p.x, p.y);
              out.diag = { px: Math.round(p.x), py: Math.round(p.y), inRock: lv.solidWorld(p.x, p.y), tileSolid: lv.solidAt(ti, tj), reach: lv.dist[tj * lv.W + ti],
                tgt: tgt && [Math.round(tgt.x), Math.round(tgt.y)], tgtType: tgt === G.rift ? 'rift' : G.shards.includes(tgt) ? 'shard' : 'explore',
                fieldHere: field ? field[tj * lv.W + ti] : null, dir: [dx.toFixed(2), dy.toFixed(2)], move, freeze, slow, shardsLeft: G.shards.length, req: G.required - G.levelShards,
                v: [Math.round(p.vx), Math.round(p.vy)], keys: Object.keys(Input.keys).filter((k) => Input.keys[k]) };
            }
          }
          lastPos = [p.x, p.y]; lastProg = t;
        }
      }
      out.flaresUsed = G.flaresThrown || 0;
      out.depth = G.run.depth; out.cc = G.closeCalls; out.calm = G.eelCalmed || 0; out.score = G.run.score; out.time = Math.round(t);
      return out;
    }, [USE_FLARES, BLIND, GENTLE, WITH, FROM]);
    results.push(res);
    if (res.diag) console.log('DIAG', JSON.stringify(res.diag));
    console.log(`run ${r + 1}: depth ${res.depth}${res.won ? ' WON' : res.died ? ' died' : ' timeout'} time ${res.time}s depthTimes ${res.depthTimes.join(',')} hits ${JSON.stringify(res.hits)} stuck ${res.stuck} goals ${(res.goals || []).join(',')} closeCalls ${res.cc} eelCalmed ${res.calm}`);
  }
  const avg = results.reduce((a, r) => a + r.depth, 0) / results.length;
  const early = results.filter((r) => r.died && r.depth <= 2).length;
  console.log('early deaths (depth<=2):', early, '/', results.length);
  console.log('avg depth', avg.toFixed(2), 'wins', results.filter((r) => r.won).length);
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
