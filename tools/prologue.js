// Prologue: shows on first dive only, skippable, then starts the run; second dive skips it.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
  await p.click('#btn-play'); await p.waitForTimeout(300);
  const s1 = await p.evaluate(() => [G.state, UI.current]);
  await p.waitForTimeout(7500); await p.screenshot({ path: path.join(__dirname, 'shots/60-prologue.png') });
  await p.keyboard.press('KeyF'); await p.waitForTimeout(500);
  const s2 = await p.evaluate(() => [G.state, G.run && G.run.pings, G.flaresLeft]);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.click('#btn-pause-menu'); await p.waitForTimeout(500);
  await p.click('#btn-play'); await p.waitForTimeout(400);
  const s3 = await p.evaluate(() => G.state);
  // auto-advance without input
  await p.evaluate(() => localStorage.removeItem('echodeep.prologueSeen'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.click('#btn-pause-menu'); await p.waitForTimeout(500);
  await p.click('#btn-daily'); await p.waitForTimeout(500); const t4 = await p.evaluate(() => G.state);
  await p.waitForFunction(() => G.state === 'play', null, { timeout: 60000 }); // by state, not by clock: a machine that naps mid-wait must not fail this
  const s4 = await p.evaluate(() => [G.state, !!G.run.daily]);
  console.log('first dive shows prologue:', s1.join('/'), '| skip -> ', s2.join('/'), '| second dive:', s3, '| auto-advance daily:', s4.join('/'));
  const G_FLARES = 2;
  console.log('PASS:', s1[0] === 'prologue' && s2[0] === 'play' && s2[1] === 0 && s2[2] === G_FLARES && s3 === 'play' && t4 === 'prologue' && s4[0] === 'play' && s4[1]);
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
