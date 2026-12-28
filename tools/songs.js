// Songs (lasting goals) and gifts (starting bonuses they unlock): counting per dive, chaining,
// persistence, gifts applied to normal dives but never to Daily Dives, and the screens.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => { if (!localStorage.getItem('t')) { localStorage.setItem('t', '1'); localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.settings', JSON.stringify({ hints: false })); } });
  const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
  const shot = (n) => p.screenshot({ path: path.join(__dirname, `shots/${n}.png`) });
  await p.goto(url); await p.waitForTimeout(600);
  const res = {};
  await p.click('#btn-play'); await p.waitForTimeout(1500); await shot('210-intro-songs');
  Object.assign(res, await p.evaluate(() => {
    const r = {}, real = G.frame; G.frame = () => {};
    const step = (n) => { for (let i = 0; i < n; i++) { G.time += 1 / 60; G.update(1 / 60); Input.pressed = {}; } };
    const fresh = (...done) => { Songs.list = done; Store.set('songs', done); G.settings.gift = undefined; G.newRun(); G.enemies = []; G.hintQueue = []; };
    const all = SONGS.map((s) => s.id), upto = (id) => all.slice(0, all.indexOf(id));
    // real pickups, through the simulation
    fresh(); for (let i = 0; i < 3; i++) { const s = G.shards[0]; s.x = G.player.x; s.y = G.player.y; step(1); }
    r.notEarly = !Songs.has('gather') && Songs.progress(SONGS[0], G.run) === 3;
    { const s = G.shards[0]; s.x = G.player.x; s.y = G.player.y; step(1); } r.gather = Songs.has('gather') && G.hintQueue.some((h) => h.song);
    r.stored = JSON.parse(localStorage.getItem('echodeep.songs')).includes('gather');
    // only the active three count
    fresh(); G.run.deeds = {}; Songs.reach('heart', 1); r.inactiveWaits = !Songs.has('heart');
    // counts don't carry over to the next dive
    fresh(); Songs.add('shards', 3); G.newRun(); G.enemies = []; r.perDive = Songs.progress(SONGS[0], G.run) === 0;
    // stillness, in the simulation: 12 s hidden
    fresh('gather', 'down'); G.time += 10; G.currents = []; step(60 * 11); const early = Songs.has('hush'); step(60 * 3); r.hush = !early && Songs.has('hush');
    // depth edges: quiet, clean, streak, cold
    fresh(...upto('quiet')); G.run.pings = 10; G.descend(); r.quiet = Songs.has('quiet');
    fresh(...upto('quiet')); G.run.pings = 11; G.descend(); r.quietNo = !Songs.has('quiet');
    fresh(...upto('clean')); G.startDepth(3); G.enemies = []; G.run.hits++; G.descend(); r.cleanNo = !Songs.has('clean'); G.startDepth(4); G.enemies = []; G.descend(); r.clean = Songs.has('clean');
    fresh(...upto('ghost')); G.descend(); const g1 = Songs.has('ghost'); G.startDepth(2); G.descend(); r.ghost = !g1 && Songs.has('ghost');
    fresh(...upto('cold')); Input.pressed = { KeyF: true }; step(1); G.startDepth(4); r.coldNo = G.run.threw && !Songs.has('cold'); fresh(...upto('cold')); G.startDepth(4); r.cold = Songs.has('cold');
    fresh(...upto('thunder')); { const e = { x: G.player.x + 30, y: G.player.y, type: 'eel' }; for (let i = 0; i < 3; i++) G.stunEnemy(e, G.player.x, G.player.y); } r.thunder = Songs.has('thunder');
    fresh(...upto('heart')); G.win(); r.heart = Songs.has('heart') && Songs.active().length === 0;
    // chain: a song that becomes active already satisfied finishes at once
    fresh(...upto('garden').slice(0, -3)); G.run.deeds = { depth: 4 }; for (const k of ['close', 'stun', 'quiet']) Songs.add(k, 3); r.chain = Songs.has('garden');
    // gifts: thresholds, first one worn automatically, effect, daily exclusion
    fresh('gather'); r.noGift = !Songs.gift(); Songs.reach('depth', 2); r.autoGift = Songs.gift() && Songs.gift().id === 'ember';
    G.newRun(); r.ember = G.run.stats.flares === 3 && G.flaresLeft === 3 && G.run.taken.flares === 1;
    G.newRun(true); r.dailyPlain = G.run.stats.flares === 2 && !Object.keys(G.run.taken).length;
    Songs.list = all.slice(0, 5); G.settings.gift = 'shell'; G.newRun(); r.shell = G.player.hp === 4 && G.run.stats.maxHp === 4;
    G.settings.gift = 'choice'; G.newRun(); r.lockedIgnored = G.state === 'play' && !Object.keys(G.run.taken).length;
    Songs.list = all.slice(0, 12); Store.set('songs', Songs.list); G.newRun(); r.inherit = G.state === 'upgrade' && UI.cards.length === 3 && UI.cards.every((u) => u.key);
    G.frame = real; return r;
  }));
  await p.waitForTimeout(1000); await shot('211-inheritance');
  await p.keyboard.press('Digit2'); await p.waitForTimeout(500);
  res.inheritPlays = await p.evaluate(() => G.state === 'play' && G.run.depth === 1 && Object.keys(G.run.taken).length === 1);
  // screens, driven with real keys and clicks, after a reload (so this is the saved state)
  // Under load, Chrome's throwaway test profile now and then comes back from a reload with all of
  // localStorage empty (even keys the game never wrote). Say so and set the save up again.
  for (let k = 0; k < 4; k++) {
    await p.evaluate(() => { localStorage.setItem('kept', '1'); Store.set('songs', SONGS.slice(0, 6).map((s) => s.id)); Store.set('giftsSeen', 1); G.settings.gift = 'ember'; Store.set('settings', G.settings); });
    await p.reload(); await p.waitForTimeout(900);
    if (await p.evaluate(() => localStorage.getItem('kept'))) break;
    console.log('NOTE: Chrome dropped the whole localStorage on reload; retrying');
  }
  res.badge = (await p.textContent('#btn-songs .badge')) === '1'; await shot('212-menu');
  await p.click('#btn-songs'); await p.waitForTimeout(500); await shot('213-songs');
  await p.click('.gift.locked', { force: true }); res.lockedClick = await p.evaluate(() => Songs.gift().id === 'ember');
  await p.click('.gift[data-id="shell"]'); res.pick = await p.evaluate(() => Songs.gift().id === 'shell' && Store.get('settings').gift === 'shell' && document.querySelectorAll('.gift.sel').length === 1);
  await p.click('.gift[data-id="shell"]'); res.unpick = await p.evaluate(() => !Songs.gift());
  await p.click('.gift[data-id="shell"]');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); res.escape = await p.evaluate(() => UI.current === 'menu' && !document.querySelector('#btn-songs .badge'));
  await p.click('#btn-play'); await p.waitForTimeout(700); await p.evaluate(() => { Songs.add('stun', 2); }); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  res.pause = await p.evaluate(() => UI.current === 'pause' && document.querySelectorAll('#pause .song').length === 3 && document.querySelector('#pause .song em').textContent === '2 / 3'); await shot('214-pause');
  await p.click('#btn-resume'); await p.evaluate(() => { Songs.add('stun'); });
  res.toast = await p.waitForFunction(() => document.querySelector('#toast').matches('.song.show'), null, { timeout: 8000 }).then(() => true, () => false); await shot('215-song-toast');
  await p.evaluate(() => { Songs.reach('depth', 4); Songs.add('quiet'); G.run.score = 6350; G.run.killer = 'lurker'; G.player.hp = 0; G.die(); }); await p.waitForTimeout(6500); await shot('216-dead');
  // nothing may be cut off or scroll sideways, on a desktop, a laptop and a phone
  const fit = async (id) => p.evaluate((id) => { const s = document.getElementById(id), out = [...s.querySelectorAll('button, .song, .gift')].filter((e) => e.offsetParent && (e.getBoundingClientRect().left < 0 || e.getBoundingClientRect().right > innerWidth + 1)); const last = [...s.querySelectorAll('button')].pop().getBoundingClientRect(); const hit = document.elementFromPoint(last.left + last.width / 2, last.top + last.height / 2); return !out.length && last.bottom <= innerHeight + 1 && !!hit && hit.tagName === 'BUTTON'; }, id);
  for (const [w, h] of [[1280, 760], [1366, 640], [390, 780]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); res[`fitDead${w}`] = await fit('dead'); if (w !== 1280) await shot(`217-dead-${w}`);
    await p.evaluate(() => { UI.renderSongs(); UI.show('songs'); }); await p.waitForTimeout(250); res[`fitSongs${w}`] = await fit('songs'); if (w !== 1280) await shot(`218-songs-${w}`);
    await p.evaluate(() => UI.show('menu')); await p.waitForTimeout(250); res[`fitMenu${w}`] = await fit('menu'); if (w !== 1280) await shot(`219-menu-${w}`);
    await p.evaluate(() => UI.show('dead'));
  }
  console.log(JSON.stringify(res)); console.log('ERRORS', errs.join('\n') || 'none');
  console.log('ALL PASS:', Object.values(res).every(Boolean) && !errs.length);
  await b.close();
})();
