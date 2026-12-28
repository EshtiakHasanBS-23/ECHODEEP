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
  ['hiss', 'Sound.hiss(0, 1)'], ['rumble', 'Sound.rumble(0, 1)'], ['crystal', 'Sound.crystal(0, 1, 2)'], ['riftOpen', 'Sound.riftOpen(false)'], ['riftFinal', 'Sound.riftOpen(true)'], ['gemLand', 'Sound.gemLand(3)'], ['songDone', 'Sound.songDone()'], ['voice', 'Sound.voice(0, 1, 2)'], ['pingMid', 'Sound.ping(0.6)'], ['ventRumble', 'Sound.ventRumble(0, 1)'], ['ventErupt', 'Sound.ventErupt(0, 1)'], ['rattle', 'Sound.rattle(0, 1)'], ['rustle', 'Sound.rustle(0, 1)'], ['murmurEcho', 'Sound.murmurEcho(0, 1)'], ['bellSwing', 'Sound.bellSwing(0, 1)'], ['bellToll', 'Sound.bellToll(0, 1)'], ['fallenSong', 'Sound.fallenSong(0, 1)'], ['chargeHum', 'Sound.chargeHum(0.4); Sound.chargeHum(1)'], ['amb_drip', "Sound.ambSolo(); Sound.ambEvent('drip')"], ['amb_whale', "Sound.ambSolo(); Sound.ambEvent('whale')"], ['amb_swell', "Sound.ambSolo(); Sound.ambEvent('swell')"], ['amb_creak', "Sound.ambSolo(); Sound.ambEvent('creak')"], ['amb_bubbles', "Sound.ambSolo(); Sound.ambEvent('bubbles')"], ['amb_murmur', "Sound.ambSolo(); Sound.ambEvent('murmur')"], ['amb_clack', "Sound.ambSolo(); Sound.ambEvent('clack')"], ['amb_groan', "Sound.ambSolo(); Sound.ambEvent('groan')"], ['amb_thud', "Sound.ambSolo(); Sound.ambEvent('thud')"], ['amb_choir', "Sound.ambSolo(); Sound.ambEvent('choir')"], ['amb_vent', "Sound.ambSolo(); Sound.ambEvent('vent')"], ['amb_pulse', "Sound.ambSolo(); Sound.ambEvent('pulse')"],
  ['MUSIC', ''], ['MUSIC_DREAD', 'Sound.setTension(1, true)'], ['MUSIC_HIDDEN', 'Sound.setHidden(true)'],
];
(async () => {
  const b0 = await chromium.launch({ channel: 'chrome', headless: true });
  // no per-page timeout: a machine that sleeps mid-run would trip it; run-all.sh caps the whole test
  const b = await b0.newContext(); b.setDefaultTimeout(0); b.setDefaultNavigationTimeout(0);
  const rows = [];
  const onlyMix = process.argv[2] === 'mix'; // quick: just the mix-state check
  // each sound renders offline in its own page, so four can go at once without affecting levels
  const todo = onlyMix ? [] : SOUNDS.map((s, i) => [i, ...s]);
  const render = async ([i, name, call]) => {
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
      let peak = 0, sum = 0, nan = false, n = 0, hf = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) {
          const v = d[i];
          if (!isFinite(v)) { nan = true; continue; }
          const a = Math.abs(v); if (a > peak) peak = a;
          sum += v * v; n++; if (i) { const dv = v - d[i - 1]; if (isFinite(dv)) hf += dv * dv; }
        }
      }
      return { peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1), hfDb: +(10 * Math.log10(hf / n + 1e-12)).toFixed(1), nan };
    }, { call, music: name.startsWith('MUSIC') || name.startsWith('amb_') });
    rows[i] = { name, ...r, errs: errs.length };
    await p.close();
  };
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await render(todo.shift()); }));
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
  {
    const p = await b.newPage();
    await p.addInitScript(() => {
      const off = new OfflineAudioContext(2, 44100 * 3, 44100);
      Object.defineProperty(off, 'state', { get: () => 'running' }); off.resume = () => Promise.resolve();
      window.__off = off; window.AudioContext = function () { return off; }; window.webkitAudioContext = window.AudioContext;
    });
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(300);
    const mix = await p.evaluate(async () => {
      Sound.init(); const open = Sound.mixInfo().muffleHz;
      Sound.setHidden(true); Sound.setTension(1, true);
      await window.__off.startRendering(); // automation runs to t = 3 s
      const m = Sound.mixInfo();
      return { open: Math.round(open), hidden: Math.round(m.muffleHz), dread: +m.dread.toFixed(3) };
    });
    console.log('MIX', JSON.stringify(mix), 'muffle ok', mix.open > 15000 && mix.hidden < 1200, 'dread ok', mix.dread > 0.03);
    await p.close();
  }
  for (const r of rows) {
    const flag = r.nan ? 'NaN!' : r.peak < 0.005 ? 'SILENT!' : r.peak > 0.99 ? 'CLIPS!' : '';
    console.log(r.name.padEnd(10), 'peak', String(r.peak).padEnd(6), 'rms', String(r.rmsDb).padEnd(6), 'dB', 'hf', String(r.hfDb).padEnd(6), flag, r.errs ? 'ERR' : '');
  }
  await b0.close();
})();
