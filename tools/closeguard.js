// Preloaded by run-all.sh. Once a test has printed its results, Playwright's browser.close() now
// and then never resolves and the finished test would hang forever. Give it 5 s, then exit.
const { chromium } = require('playwright');
const launch = chromium.launch.bind(chromium);
// A test that is still going after 150 s is about to be cut off with nothing to show: say which
// step it is stuck on first.
const steps = new Map(); let serial = 0;
const watch = (p) => {
  for (const m of ['goto', 'reload', 'click', 'evaluate', 'screenshot', 'waitForFunction', 'waitForTimeout', 'setViewportSize', 'textContent']) {
    const f = p[m].bind(p);
    p[m] = (...a) => { const id = ++serial, at = (new Error().stack.split('\n')[2] || '').trim(); steps.set(id, { m, at, t: Date.now() }); return f(...a).finally(() => steps.delete(id)); };
  }
};
setTimeout(() => { for (const s of steps.values()) console.log(`STUCK ${Math.round((Date.now() - s.t) / 1000)}s in ${s.m} ${s.at}`); }, +process.env.STUCK_MS || 150000).unref();
chromium.launch = async (...a) => {
  const b = await launch(...a), close = b.close.bind(b);
  b.close = () => Promise.race([close(), new Promise((r) => setTimeout(r, 5000).unref())]).then(() => { setTimeout(() => process.exit(process.exitCode || 0), 1500).unref(); });
  // Playwright's 30 s limits keep counting while the machine sleeps, which failed healthy tests.
  // run-all.sh caps every test anyway, so drop them.
  for (const k of ['newPage', 'newContext']) {
    const make = b[k].bind(b);
    b[k] = async (...o) => { const p = await make(...o); p.setDefaultTimeout(0); p.setDefaultNavigationTimeout(0); if (k === 'newPage') watch(p); return p; };
  }
  return b;
};
