// Shade behaviour: hunts visible (moving) player, loses a still one, eats flares, damages on swoop.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
  await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const res = {};
    const setup = () => {
      G.newRun(); G.settings.hints = false; G.startDepth(4);
      G.depthStartT = G.time - 10; // skip the arrival-card grace period (hiding is off while it plays)
      G.enemies = G.enemies.filter((e) => e.type === 'shade').slice(0, 1);
      const sh = G.enemies[0], pl = G.player;
      // put the shade 230px away in line of sight
      for (let a = 0; a < 6.28; a += 0.3) { const x = pl.x + Math.cos(a) * 230, y = pl.y + Math.sin(a) * 230; if (!G.level.solidWorld(x, y) && G.level.los(pl.x, pl.y, x, y)) { sh.x = x; sh.y = y; break; } }
      sh.state = 'drift'; sh.vx = sh.vy = 0;
      return [sh, pl];
    };
    // put the shade at distance r from the player along a clear line of sight
    const place = (sh, pl, r) => {
      for (let a = 0; a < 6.28; a += 0.2) { const x = pl.x + Math.cos(a) * r, y = pl.y + Math.sin(a) * r; if (!G.level.solidWorld(x, y) && G.level.los(pl.x, pl.y, x, y)) { sh.x = x; sh.y = y; return true; } }
      return false;
    };
    // 1) moving player gets stalked
    let [sh, pl] = setup(); pl.inv = 99;
    place(sh, pl, 230); sh.state = 'drift';
    { const hx = pl.x, hy = pl.y; Input.keys.KeyW = true;              // actively swimming (pinned), so never hidden
      for (let i = 0; i < 30; i++) { G.update(1 / 60); pl.x = hx; pl.y = hy; }
      Input.keys.KeyW = false; }
    res.stalksMovingPlayer = ['stalk', 'windup', 'swoop', 'recover'].includes(sh.state);
    // 2) stillness: player freezes -> hidden -> shade gives up
    [sh, pl] = setup(); pl.inv = 99;
    for (let i = 0; i < 20; i++) { pl.vx = 120; G.update(1 / 60); }
    for (let i = 0; i < 240; i++) { pl.vx = 0; pl.vy = 0; G.update(1 / 60); }
    res.playerHidden = pl.hidden === true;
    res.losesStillPlayer = sh.state === 'drift';
    // 3) swoop damages a visible, nearby player
    [sh, pl] = setup(); pl.inv = 0; pl.hp = 3;
    place(sh, pl, 120); sh.state = 'stalk';
    // a player who keeps pressing a direction (here: pinned, as if pushing into rock) does NOT freeze
    const hx = pl.x, hy = pl.y; Input.keys.KeyW = true;
    for (let i = 0; i < 150 && pl.hp === 3; i++) { G.update(1 / 60); if (pl.hp === 3) { pl.x = hx; pl.y = hy; pl.vx = pl.vy = 0; } }
    Input.keys.KeyW = false;
    res.swoopHurts = pl.hp < 3;
    // 4) eats flares
    [sh, pl] = setup(); pl.inv = 99;
    { const a = Math.atan2(pl.y - sh.y, pl.x - sh.x); G.flares.push(new Flare(sh.x + Math.cos(a) * 60, sh.y + Math.sin(a) * 60, 0, 0)); } // on the clear line toward the player
    for (let i = 0; i < 120; i++) G.update(1 / 60);
    res.eatsFlare = G.flares.length === 0;
    // 5) full-charge stun must not disable the Shade forever
    [sh, pl] = setup(); pl.inv = 99;
    place(sh, pl, 90); sh.state = 'stalk';
    if (G.level.los(pl.x, pl.y, sh.x, sh.y)) {
      G.firePing(1);
      const stunned = sh.stun > 0;
      for (let i = 0; i < 200; i++) G.update(1 / 60);         // stun wears off
      for (let i = 0; i < 40; i++) { pl.vx = 120; pl.still = 0; G.update(1 / 60); }
      res.recoversFromStun = stunned && sh.stun <= 0 && ['drift', 'stalk', 'windup', 'swoop', 'recover', 'feed'].includes(sh.state) && sh.state !== 'search';
    } else res.recoversFromStun = true;
    // 7) freezing on the wind-up tell (letting go of the keys) calls the swoop off
    [sh, pl] = setup(); pl.inv = 0; pl.hp = 3;
    place(sh, pl, 140); sh.state = 'windup'; sh.timer = 0;
    Input.keys.KeyD = false; pl.vx = 220; pl.vy = 0;          // still coasting at speed
    for (let i = 0; i < 60; i++) G.update(1 / 60);
    res.freezeOnTellWorks = pl.hp === 3 && sh.state !== 'swoop';
    // 6) pushing into a wall is not "still"
    [sh, pl] = setup(); pl.inv = 99;
    Input.keys.KeyA = true; Input.keys.KeyW = true;
    for (let i = 0; i < 180; i++) G.update(1 / 60);
    res.wallPushNotHidden = !pl.hidden;
    Input.keys.KeyA = false; Input.keys.KeyW = false;
    // 9) no hiding while the arrival card plays (the player hasn't touched a key yet)
    G.newRun(); G.startDepth(4); for (const k in Input.keys) Input.keys[k] = false;
    for (let i = 0; i < 120; i++) { G.time += 1 / 60; G.update(1 / 60); } // 2 s of stillness, inside the 3 s grace
    const early = G.player.hidden;
    for (let i = 0; i < 90; i++) { G.time += 1 / 60; G.update(1 / 60); } // past the grace: now it counts
    res.noHideDuringArrival = !early && G.player.hidden;
    return res;
  });
  console.log(JSON.stringify(r));
  console.log('ALL PASS:', Object.values(r).every(Boolean));
  // visual
  await p.evaluate(() => { G.newRun(); G.settings.hints = false; G.startDepth(5); const sh = G.enemies.find((e) => e.type === 'shade'); sh.x = G.player.x + 110; sh.y = G.player.y - 20; sh.state = 'stalk'; G.player.inv = 99; G.firePing(0.4); });
  await p.waitForTimeout(500); await p.screenshot({ path: path.join(__dirname, 'shots/80-shade.png') });
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
