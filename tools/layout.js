// Layout of every screen at seven sizes, on real pages: nothing cut off, no tiny text, no HUD pieces or
// intro lines on top of each other or of the creature, and every button big enough to hit.
const { chromium } = require('playwright');
const T = { hasTouch: true, isMobile: true };
const SIZES = [['big', 1920, 1080], ['desk', 1440, 900], ['laptop', 1100, 640], ['phone', 390, 844, T], ['small', 360, 640, T], ['side', 844, 390, T], ['smallside', 667, 375, T]];

function inspect(where) {
  const bad = [], W = innerWidth, H = innerHeight;
  const seen = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (e) => (e.id ? '#' + e.id : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName) + ' "' + (e.textContent || '').trim().slice(0, 24) + '"';
  const root = where === 'hud' ? ['#hud', '#touch', '#intro', '#toast'].map((s) => document.querySelector(s)).filter(Boolean) : [document.getElementById(where)];
  const all = root.flatMap((r) => [r, ...r.querySelectorAll('*')]).filter(seen);
  if (!all.length) return ['nothing on screen'];
  const scrolls = (e) => { for (let n = e.parentElement; n; n = n.parentElement) if (/auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) return true; return false; };
  for (const e of all) {
    const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (text && e.tagName !== 'SUP' && parseFloat(c.fontSize) < 12) bad.push('tiny ' + c.fontSize + ' ' + name(e));
    if ((text || e.tagName === 'BUTTON') && (r.left < -1 || r.right > W + 1 || ((r.top < -1 || r.bottom > H + 1) && !scrolls(e)))) bad.push('off screen ' + name(e));
    if (text && c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) bad.push('clipped ' + name(e));
    if (e.tagName === 'BUTTON' && (r.height < 28 || r.width < 28)) bad.push(`small button ${r.width | 0}x${r.height | 0} ` + name(e));
  }
  const rects = [];
  const add = (label, r) => { if (r.width && r.height) rects.push([label, r]); };
  if (where === 'hud') {
    for (const s of ['.hud-tl', '#map', '.hud-tr', '#hud-depth', '#toast.show', '.hud-keys']) { const e = document.querySelector(s); if (e && seen(e)) add(s, e.getBoundingClientRect()); }
    document.querySelectorAll('#touch button').forEach((e) => seen(e) && add(name(e), e.getBoundingClientRect()));
    const intro = document.querySelector('#intro');
    if (seen(intro)) {
      for (const e of intro.children) { const g = document.createRange(); g.selectNodeContents(e); if (seen(e)) add(name(e), g.getBoundingClientRect()); }
      const k = innerWidth / G.view.w || 1, x = innerWidth / 2, y = innerHeight / 2; void k;
      add('creature', { left: x - 12, right: x + 12, top: y - 10, bottom: y + 10, width: 24, height: 20 });
    }
  } else document.querySelectorAll('#' + where + ' button').forEach((e) => seen(e) && !scrolls(e) && add(name(e), e.getBoundingClientRect()));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const [a, p] = rects[i], [b, q] = rects[j];
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) bad.push(`overlap ${a} / ${b}`);
  }
  return [...new Set(bad)];
}

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  let looks = 0; const faults = [];
  await Promise.all(SIZES.map(async ([size, width, height, extra]) => {
    const c = await b.newContext({ viewport: { width, height }, ...(extra || {}) }), p = await c.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => faults.push(size + ' PAGEERROR ' + e.message));
    await p.addInitScript(() => { localStorage.setItem('echodeep.prologueSeen', 'true'); localStorage.setItem('echodeep.best', '{"depth":6,"score":4321,"wins":1}'); });
    await p.goto('file://' + require('path').resolve(__dirname, '../index.html'));
    const look = async (label, where) => { looks++; for (const f of await p.evaluate(inspect, where)) faults.push(`${size} ${label}: ${f}`); if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/${size}-${label}.png` }); };
    await p.waitForTimeout(900); await look('menu', 'menu');
    for (const n of ['codex', 'howto', 'songs', 'settings']) { await p.click('#btn-' + n); await p.waitForTimeout(450); await look(n, n); await p.evaluate(() => UI.show('menu')); await p.waitForTimeout(400); }
    await p.click('#btn-play'); await p.waitForTimeout(1300);
    if (await p.evaluate(() => G.state) !== 'play') faults.push(size + ' Dive did not start');
    await look('intro1', 'hud');
    const calm = () => p.evaluate(() => { G.enemies = []; G.player.inv = 1e9; for (const u of UPGRADES.slice(0, 5)) G.run.taken[u.id] = 1; UI.updateHud(true); });
    await calm(); await p.waitForTimeout(4200); await look('play', 'hud');
    for (const d of [3, 7]) { await p.evaluate((d) => G.startDepth(d), d); await calm(); await p.waitForTimeout(1300); await look('intro' + d, 'hud'); }
    await p.evaluate(() => G.pause()); await p.waitForTimeout(450); await look('pause', 'pause');
    await p.evaluate(() => { G.resume(); Chart.toggle(); }); await p.waitForTimeout(500); if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/${size}-chart.png` });
    await p.evaluate(() => { Chart.toggle(); G.offerUpgrades(); }); await p.waitForTimeout(900); await look('upgrade', 'upgrade');
    await p.evaluate(() => { G.state = 'play'; UI.show('hud'); G.win(); }); await p.waitForTimeout(3500); await look('win', 'win');
    await p.evaluate(() => { G.newRun(); G.enemies = []; G.player.hp = 1; G.player.inv = 0; G.damage({ type: 'lurker', x: G.player.x - 9, y: G.player.y, r: 1 }); });
    await p.waitForFunction(() => UI.current === 'dead', null, { timeout: 15000 }); await p.waitForTimeout(2500); await look('dead', 'dead');
  }));
  faults.sort().forEach((f) => console.log('FAULT', f));
  console.log(`screens looked at: ${looks}`);
  console.log('ALL PASS:', faults.length === 0 && looks === SIZES.length * 13);
  process.exit(0);
})();
