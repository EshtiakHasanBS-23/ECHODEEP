// Preloaded by run-all.sh. Once a test has printed its results, Playwright's browser.close() now
// and then never resolves and the finished test would hang forever. Give it 5 s, then exit.
const { chromium } = require('playwright');
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await launch(...a), close = b.close.bind(b);
  b.close = () => Promise.race([close(), new Promise((r) => setTimeout(r, 5000).unref())]).then(() => { setTimeout(() => process.exit(process.exitCode || 0), 1500).unref(); });
  return b;
};
