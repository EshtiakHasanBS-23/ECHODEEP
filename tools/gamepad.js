// Gamepad test with a mocked controller: menu nav, swim, ping, pause.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.addInitScript(() => { try { localStorage.setItem('echodeep.prologueSeen', 'true'); } catch (e) {} });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + e.stack));
  await p.addInitScript(() => {
    window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), connected: true, id: 'mock' };
    navigator.getGamepads = () => [window.__pad];
  });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700);
  const btn = (i, v) => p.evaluate(([i, v]) => { window.__pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; }, [i, v]);
  const axis = (x, y) => p.evaluate(([x, y]) => { window.__pad.axes[0] = x; window.__pad.axes[1] = y; }, [x, y]);
  const tap = async (i) => { await btn(i, true); await p.waitForTimeout(120); await btn(i, false); await p.waitForTimeout(120); };
  await tap(13); // d-pad down -> focus 2nd button (Daily) after activation
  const focused = await p.evaluate(() => document.activeElement.id);
  await tap(12); // back up to Dive
  await tap(0);  // A
  await p.waitForTimeout(500);
  console.log('focused after down:', focused, '| state after A:', await p.evaluate(() => G.state));
  const x0 = await p.evaluate(() => G.player.x);
  await axis(1, 0); await p.waitForTimeout(700); await axis(0, 0);
  console.log('moved right by', Math.round((await p.evaluate(() => G.player.x)) - x0));
  const pings0 = await p.evaluate(() => G.run.pings);
  await tap(0); await p.waitForTimeout(200);
  console.log('pings', pings0, '->', await p.evaluate(() => G.run.pings));
  await tap(9); console.log('after start:', await p.evaluate(() => G.state));
  await tap(1); console.log('after B:', await p.evaluate(() => G.state));
  console.log('ERRORS', errs.join('\n') || 'none');
  await b.close();
})();
