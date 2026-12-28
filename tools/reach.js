// Body-reachability audit. The pathing grid (and the generator's own route check)
// works on 28 px tiles, but the player is a 9 px-radius disc colliding with the
// smoothed marching-squares outline, which can pinch a 1-tile gap shut. This
// builds real levels, flood-fills where the *disc* can go, and reports levels
// whose Rift or required shards are only reachable on paper.
// Usage: node reach.js [levelsPerDepth=40]
const { chromium } = require('playwright');
const path = require('path');
const N = +process.argv[2] || 40;
const RAD = +process.argv[3] || 9; // body radius to test (default: the real player, 9 px)
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(400);
  const out = await p.evaluate(([N, RAD]) => {
    const R = RAD;
    const clearOK = (lv, x, y) => {
      if (lv.solidWorld(x, y)) return false;
      const S = lv.S, W = lv.W, segs = lv.segs, ci = Math.floor(x / S), cj = Math.floor(y / S);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= W || j >= lv.H) continue;
        const list = lv.cellSegs[j * W + i]; if (!list) continue;
        for (const n of list) {
          const o = n * 4, x1 = segs[o], y1 = segs[o + 1], sx = segs[o + 2] - x1, sy = segs[o + 3] - y1;
          let t = ((x - x1) * sx + (y - y1) * sy) / (sx * sx + sy * sy); t = t < 0 ? 0 : t > 1 ? 1 : t;
          if (Math.hypot(x - x1 - sx * t, y - y1 - sy * t) < R * 0.97) return false;
        }
      }
      return true;
    };
    const res = { checked: 0, fails: [], goals: {} };
    G.newRun(true); G.settings.hints = false;
    for (let d = 1; d <= 10; d++) for (let k = 0; k < N; k++) {
      G.run.daily = 'reach' + k; G.run.flip = k & 1; G.startDepth(d); // both goal orders
      const lv = G.level, st = 5, gw = Math.ceil(lv.W * lv.S / st), gh = Math.ceil(lv.H * lv.S / st);
      const seen = new Uint8Array(gw * gh), q = [];
      const cell = (x, y) => Math.floor(y / st) * gw + Math.floor(x / st);
      // seed from every clear spot near the spawn (it may hug a wall)
      for (let yy = G.player.y - 36; yy <= G.player.y + 36; yy += st) for (let xx = G.player.x - 36; xx <= G.player.x + 36; xx += st) {
        const c = cell(xx, yy); if (!seen[c] && clearOK(lv, Math.floor(xx / st) * st + st / 2, Math.floor(yy / st) * st + st / 2)) { seen[c] = 1; q.push(c); }
      }
      while (q.length) {
        const c = q.pop(), i = c % gw, j = (c / gw) | 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
          const nc = nj * gw + ni; if (seen[nc]) continue;
          if (!clearOK(lv, ni * st + st / 2, nj * st + st / 2)) { seen[nc] = 2; continue; }
          seen[nc] = 1; q.push(nc);
        }
      }
      // a target counts as reachable if the disc can get within pickup range of it
      const near = (x, y, rad) => { for (let yy = y - rad; yy <= y + rad; yy += st) for (let xx = x - rad; xx <= x + rad; xx += st) { const c = cell(xx, yy); if (c >= 0 && c < seen.length && seen[c] === 1 && Math.hypot(xx - x, yy - y) <= rad) return true; } return false; };
      const shardsOK = G.shards.filter((s) => near(s.x, s.y, 22)).length;
      const riftOK = near(G.rift.x, G.rift.y, 30);
      res.checked++; res.goals[G.goal.id] = (res.goals[G.goal.id] || 0) + 1;
      const need = Math.min(G.shards.length, Math.ceil((5 + Math.floor(d * 0.7)) * 0.65)); // checked on every depth, needed or not
      const goalOK = G.stones.every((s) => near(s.x, s.y, 90)) && (!G.star || near(G.star.x, G.star.y, 22));
      if (!riftOK || !goalOK || shardsOK < need) res.fails.push({ d, seed: 'reach' + k, riftOK, goalOK, goal: G.goal.id, shardsOK, required: need, total: G.shards.length });
    }
    return res;
  }, [N, RAD]);
  console.log('goals', JSON.stringify(out.goals)); console.log('levels checked', out.checked, 'unreachable', out.fails.length);
  for (const f of out.fails.slice(0, 20)) console.log(JSON.stringify(f));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
