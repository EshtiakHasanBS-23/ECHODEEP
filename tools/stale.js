// Old and new files mixed in the browser (what a rebuild used to cause): Dive must not fail in
// silence, and Repair must bring the current version back with progress intact. Also: a healthy
// game never shows the message.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
(async () => {
  const root = path.resolve(__dirname, '..'), type = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html' }; let old = true;
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    let b = fs.readFileSync(f); if (old && u === '/js/level.js') b = Buffer.from(b.toString().replace('  leanAt(', '  leanAtOld(')); // a level.js from before leanAt existed
    r.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain', 'cache-control': u.startsWith('/js/') ? 'max-age=9999' : 'no-cache' }); r.end(b); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 1000, height: 640 } }); p.setDefaultTimeout(10000);
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForTimeout(500);
  await p.evaluate(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.best', '{"depth":6,"score":4321,"wins":0}'); });
  // the menu already draws a cave, so the message comes up on load, before Dive is even clicked
  const o = {}; await p.reload(); await p.waitForTimeout(700); o.saysSo = await p.isVisible('#broken'); await p.screenshot({ path: path.join(__dirname, 'shots/223-repair.png') });
  old = false; // the server has the current files; only the browser's copy is old
  await p.goto('about:blank'); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForTimeout(700); o.revisitIsNotEnough = await p.isVisible('#broken');
  await Promise.all([p.waitForNavigation(), p.click('#btn-repair')]); await p.waitForTimeout(700);
  o.repaired = await p.isHidden('#broken'); await p.click('#btn-play'); await p.waitForTimeout(700);
  Object.assign(o, await p.evaluate(() => ({ plays: G.state === 'play' && UI.current === 'hud', progressKept: JSON.parse(localStorage.getItem('echodeep.best')).score === 4321 })));
  o.staysQuiet = await p.isHidden('#broken');
  console.log(JSON.stringify(o)); console.log('ALL PASS:', Object.values(o).every(Boolean)); await b.close(); srv.close(); srv.closeAllConnections();
})();
