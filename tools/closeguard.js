// Preloaded by run-all.sh. Once a test has printed its results, Playwright's browser.close() now
// and then never resolves and the finished test would hang forever. Give it 5 s, then exit.
const { chromium } = require('playwright');
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await launch(...a), close = b.close.bind(b);
  b.close = () => Promise.race([close(), new Promise((r) => setTimeout(r, 5000).unref())]).then(() => { setTimeout(() => process.exit(process.exitCode || 0), 1500).unref(); });
  // Playwright's 30 s limits keep counting while the machine sleeps, which failed healthy tests.
  // run-all.sh caps every test anyway, so drop them.
  for (const k of ['newPage', 'newContext']) {
    const make = b[k].bind(b);
    b[k] = async (...o) => { const p = await make(...o); p.setDefaultTimeout(0); p.setDefaultNavigationTimeout(0); return p; };
  }
  return b;
};
