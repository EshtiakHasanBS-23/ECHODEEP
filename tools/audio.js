// Audio QA: renders every SFX through the real Sound engine into an
// OfflineAudioContext and reports peak / RMS / silence / NaN per sound.
// Usage: node audio.js
const { chromium } = require('playwright');
const path = require('path');
const SOUNDS = [
  ['ping', 'Sound.ping(0)'], ['pingBig', 'Sound.ping(1)'], ['charge', 'Sound.charge(0.5)'],
  ['collect', 'Sound.collect(2)'], ['hurt', 'Sound.hurt()'], ['dash', 'Sound.dash()'],
  ['growl', 'Sound.growl(0, 1)'], ['screech', 'Sound.screech(0, 1)'], ['beacon', 'Sound.beacon(0, 1)'],
  ['heartbeat', 'Sound.heartbeat(1)'], ['flare', 'Sound.flare()'], ['descend', 'Sound.descend()'],
  ['death', 'Sound.death()'], ['victory', 'Sound.victory()'], ['uiHover', 'Sound.uiHover()'],
  ['uiClick', 'Sound.uiClick()'], ['shardCall', 'Sound.shardCall(0, 1)'], ['stun', 'Sound.stun(0, 1)'],
  ['hiss', 'Sound.hiss(0, 1)'], ['rumble', 'Sound.rumble(0, 1)'], ['crystal', 'Sound.crystal(0, 1, 2)'], ['MUSIC', ''],
];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const rows = [];
  for (const [name, call] of SOUNDS) {
    const p = await b.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => {
      const off = new OfflineAudioContext(2, 44100 * 5, 44100);
      Object.defineProperty(off, 'state', { get: () => 'running' });
      off.resume = () => Promise.resolve();
      window.__off = off;
      window.AudioContext = function () { return off; };
      window.webkitAudioContext = window.AudioContext;
    });
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(300);
    const r = await p.evaluate(async ({ call, music }) => {
      Sound.setVolumes(1, music ? 1 : 0, 1);
      Sound.init();
      if (call) (0, eval)(call);
      const buf = await window.__off.startRendering();
      let peak = 0, sum = 0, nan = false, n = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) {
          const v = d[i];
          if (!isFinite(v)) { nan = true; continue; }
          const a = Math.abs(v); if (a > peak) peak = a;
          sum += v * v; n++;
        }
      }
      return { peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1), nan };
    }, { call, music: name === 'MUSIC' });
    rows.push({ name, ...r, errs: errs.length });
    await p.close();
  }
  // per-depth music: the drone must glide to each depth's root (checked on a real context render)
  {
    const p = await b.newPage();
    await p.addInitScript(() => {
      const off = new OfflineAudioContext(2, 44100 * 8, 44100);
      Object.defineProperty(off, 'state', { get: () => 'running' }); off.resume = () => Promise.resolve();
      window.__off = off; window.AudioContext = function () { return off; }; window.webkitAudioContext = window.AudioContext;
    });
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(300);
    const roots = await p.evaluate(() => { Sound.init(); const out = []; for (const d of [1, 4, 8, 11]) { Sound.setBiome(d); out.push(Sound.biomeInfo().root); } return out; });
    const descending = roots[0] > roots[1] && roots[1] > roots[2];
    console.log('BIOMES roots', roots.join(','), 'descending', descending, 'endless ok', roots[3] > 0);
    await p.close();
  }
  for (const r of rows) {
    const flag = r.nan ? 'NaN!' : r.peak < 0.005 ? 'SILENT!' : r.peak > 0.99 ? 'CLIPS!' : '';
    console.log(r.name.padEnd(10), 'peak', String(r.peak).padEnd(6), 'rms', String(r.rmsDb).padEnd(6), 'dB', flag, r.errs ? 'ERR' : '');
  }
  await b.close();
})();
