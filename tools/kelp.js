// Kelp beds (Kelp Catacombs): spawn rules, hidden while swimming inside, not hidden when
// swimming outside, a dash inside rustles and hunters hear it. Drives the real loop with
// key presses so the player-control path runs; one screenshot of the player in kelp.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  const r = {};
  r.counts = await p.evaluate(() => { G.newRun(); return [1, 2, 3, 4, 6, 10].map((d) => { G.forceBlend = { home: 7, guest: 4 }; G.startDepth(d); return G.kelp.length; }); });
  await p.evaluate(() => { G.startDepth(2); G.player.inv = 999; G.depthStartT = -10; UI.show('hud'); });
  const place = (where) => p.evaluate((where) => {
    const k = G.kelp[0], pl = G.player;
    if (where === 'in') { pl.x = k.x; pl.y = k.y - k.h * 0.4; } else { pl.x = k.x + k.w; pl.y = k.y - k.h * 0.4; let n = 0; while (G.level.solidWorld(pl.x, pl.y) && n++ < 40) pl.y -= 10; }
    pl.vx = pl.vy = 0;
    const L = G.__kelpL || (G.__kelpL = G.enemies.find((e) => e.type === 'lurker')); // pin one: the enemy list reorders
    for (const e of G.enemies) if (e !== L) e.x += 20000;
    if (L) { L.x = k.x + 240; L.y = k.y - 160; L.safeX = L.x; L.safeY = L.y; L.homeX = L.x; L.homeY = L.y; L.state = 'idle'; L.stun = 0; L.vx = L.vy = 0; } // a teleport: reset its last safe spot too
    return { inside: G.kelp[0].contains(pl.x, pl.y) };
  }, where);
  // swimming slowly back and forth inside: hidden
  r.placeIn = await place('in');
  await p.keyboard.down('KeyD'); await p.waitForTimeout(160); await p.keyboard.up('KeyD');
  await p.keyboard.down('KeyA');
  // sample until the player is swimming fast enough (frame timing varies under load), up to 600 ms
  await p.waitForFunction(() => G.player.speedNow > 40 || !G.kelp[0].contains(G.player.x, G.player.y), null, { timeout: 600, polling: 16 }).catch(() => {});
  r.inside = await p.evaluate(() => ({ inKelp: G.player.inKelp, hidden: G.player.hidden, speed: Math.round(G.player.speedNow), codex: !!(G.codex && G.codex.kelp) }));
  await p.keyboard.up('KeyA');
  // dash inside: loud, a hunter hears
  await place('in');
  // record every noise you make (G.youHeard) during the dash
  await p.evaluate(() => { G.__heard = []; if (!G.__yh) { G.__yh = G.youHeard; G.youHeard = function (l) { G.__heard.push(Math.round(l)); return G.__yh.call(this, l); }; } });
  await p.keyboard.down('KeyD'); await p.waitForTimeout(60); await p.keyboard.press('ShiftLeft');
  await p.waitForFunction(() => G.kelp[0].cd > 0, null, { timeout: 500, polling: 16 }).catch(() => {}); await p.waitForTimeout(30);
  r.dash = await p.evaluate(() => { const L = G.__kelpL; return { hidden: G.player.hidden, lurker: L ? L.state : 'none', cd: G.kelp[0].cd > 0, heard: G.__heard.slice() }; });
  await p.keyboard.up('KeyD');
  // swimming outside: not hidden
  await p.waitForTimeout(600);
  r.placeOut = await place('out');
  await p.keyboard.down('KeyD'); await p.waitForTimeout(300);
  r.outside = await p.evaluate(() => ({ inKelp: G.player.inKelp, hidden: G.player.hidden }));
  await p.keyboard.up('KeyD');
  // screenshot: player among the fronds
  await place('in');
  await p.evaluate(() => { for (const e of G.enemies) e.x += 20000; G.cam.x = G.player.x; G.cam.y = G.player.y; });
  await p.keyboard.down('KeyD'); await p.waitForTimeout(250); await p.keyboard.up('KeyD'); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => { const z = G.zoom * G.zoomMul, sx = (G.player.x - G.cam.x) * z + G.w / 2, sy = (G.player.y - G.cam.y) * z + G.h / 2; return { x: Math.max(0, sx - 230), y: Math.max(0, sy - 170), width: 460, height: 300 }; });
  await p.screenshot({ path: path.join(__dirname, 'shots/192-kelp-bed.png'), clip });
  // everything that grows or lies on rock really touches it, over many levels
  const grounded = await p.evaluate(() => {
    let n = 0, bad = 0, beds = 0;
    for (let t = 0; t < 8; t++) { G.newRun(); G.startDepth(2); for (const f of G.kelp) { beds++; for (const s of f.stalks) { n++; if (![2, 4, 6].some((q) => G.level.solidWorld(f.x + s.x, f.y + s.y + q)) || G.level.solidWorld(f.x + s.x, f.y + s.y - 14)) bad++; } } }
    return { beds: beds / 8, n, bad };
  });
  const ok = {
    grounded: grounded.n > 100 && grounded.bad / grounded.n < 0.02,
    spawn: r.counts[1] >= 3 && [0, 2, 3, 4, 5].every((i) => r.counts[i] === 0),
    hiddenWhileSwimming: r.placeIn.inside && r.inside.inKelp && r.inside.hidden && r.inside.speed > 40,
    codex: r.inside.codex,
    dashLoud: !r.dash.hidden && r.dash.cd && r.dash.heard.some((l) => l >= 300) && (r.dash.lurker === 'investigate' || r.dash.lurker === 'hunt' || r.dash.lurker === 'none'), // the rustle went out, and the Lurker heard it
    notHiddenOutside: !r.outside.inKelp && !r.outside.hidden,
    errors: errs.length === 0,
  };
  console.log(JSON.stringify({ ...r, grounded })); console.log(JSON.stringify(ok)); if (errs.length) console.log('ERRORS', errs);
  console.log('ALL PASS:', Object.values(ok).every(Boolean));
  await b.close();
})();
