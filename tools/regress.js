// Regression tests for the iteration-10 review findings.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.addInitScript(() => { try { localStorage.setItem('echodeep.prologueSeen', 'true'); } catch (e) {} });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700);
  const ev = (f, a) => p.evaluate(f, a);
  const res = {};
  // #2 / double-start: Enter on menu starts exactly one run, no ping
  await ev(() => { window.__runs = 0; const o = G.newRun.bind(G); G.newRun = (...a) => { window.__runs++; return o(...a); }; });
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  res.enterStartsOnce = await ev(() => window.__runs === 1 && G.state === 'play');
  res.noPingOnStart = await ev(() => G.run.pings === 0 && !G.player.charging);
  // pings still work in play
  await p.keyboard.press('Space'); await p.waitForTimeout(200);
  res.spacePingsInPlay = await ev(() => G.run.pings === 1);
  // #6: Escape from Settings (opened from Pause) returns to Pause, not the game
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await p.click('#btn-pause-settings'); await p.waitForTimeout(150);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  res.escSettingsToPause = await ev(() => G.state === 'pause' && UI.current === 'pause');
  // #3: arrow keys move focus on pause menu, Enter activates focused button (Abandon)
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100);
  const focused = await ev(() => document.activeElement.id);
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  res.keyboardMenuNav = focused === 'btn-pause-menu' && (await ev(() => G.state)) === 'menu';
  // #3b: Daily Dive reachable by keyboard
  await ev(() => { window.__runs = 0; });
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100);
  const f2 = await ev(() => document.activeElement.id);
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  res.dailyByKeyboard = f2 === 'btn-daily' && (await ev(() => !!(G.run && G.run.daily) && window.__runs === 1));
  // #9: timers reset across depths
  res.timersReset = await ev(() => { G.slowT = 0.5; G.slowmo = 0.3; G.pendingEcho = { t: 0.3, x: 0, y: 0, R: 100 }; G.startDepth(2); return G.slowT === 0 && G.slowmo === 1 && G.pendingEcho === null; });
  // #4/#5: menu scene clears hint queue and finale state
  res.menuResets = await ev(() => { G.hint('zz' + Math.random(), 'stale', 5); G.finaleT = 3; G.startMenuScene(); return G.hintQueue.length === 0 && G.finaleT === 0; });
  // #5: no pause during finale
  res.noPauseInFinale = await ev(() => { G.newRun(); G.finaleT = 2; G.pause(); const ok = G.state === 'play'; G.finaleT = 0; return ok; });
  // #10: maxed upgrade pool skips straight to next depth
  res.maxedSkips = await ev(() => { for (const u of UPGRADES) G.run.taken[u.id] = u.max; const d = G.run.depth; G.offerUpgrades(); return G.state === 'play' && G.run.depth === d + 1; });
  // #8: endless death after a win is not logged as another win
  res.endlessHistory = await ev(() => {
    localStorage.removeItem('echodeep.history');
    G.newRun(); G.run.depth = 8; G.run.won = true; G.saveBest(); G.run.depth = 9; G.run.killer = 'eel'; G.saveBest();
    const h = Store.get('history', []); return h.length === 2 && h[0].won === false && h[1].won === true;
  });
  // Gentle difficulty: 5 shell, quieter, slower hunters; Daily ignores it
  res.gentleMode = await ev(() => {
    G.settings.difficulty = 'gentle'; G.newRun(false); G.startDepth(3);
    const l = G.enemies.find((e) => e.type === 'lurker');
    const ok = G.run.gentle && G.run.stats.maxHp === 5 && G.player.hp === 5 && G.run.stats.noise === 0.8 && Math.abs(l.speedMul - (1 + 3 * 0.045) * 0.85) < 1e-9;
    G.newRun(true); const okDaily = !G.run.gentle && G.run.stats.maxHp === 3;
    G.settings.difficulty = 'standard'; G.newRun(false); const okStd = !G.run.gentle && G.run.stats.maxHp === 3;
    return ok && okDaily && okStd;
  });
  // Regrowth stacks with Gentle's built-in regen (was a dead card)
  res.regrowthStacks = await ev(() => { G.settings.difficulty = 'gentle'; G.newRun(false); const u = UPGRADES.find((x) => x.id === 'regen'); u.apply(G.run.stats, G); const ok = G.run.stats.regen === 2; G.settings.difficulty = 'standard'; return ok; });
  // Shard Storm adds spare shards without raising the requirement
  res.shardStormSpares = await ev(() => { G.forceGoal = 'shards'; // Endless depths can have another goal
    G.newRun(); let ok = false;
    for (let i = 0; i < 40 && !ok; i++) { G.startDepth(9 + (i % 4)); if (G.mut && G.mut.id === 'shardrich') ok = G.required === Math.ceil((5 + Math.floor(G.run.depth * 0.7)) * 0.65) && G.shards.length > G.required + 3; }
    return ok;
  });
  console.log(JSON.stringify(res, null, 1));
  console.log('ALL PASS:', Object.values(res).every(Boolean));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
