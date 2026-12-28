// The score: written notes per game state, loudness of real renders, and the live wiring.
// `node score.js wav <dir>` also writes each state as a .wav, to be judged by ear.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html'), WAV = process.argv[2] === 'wav' && process.argv[3];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
  const res = {}, errs = [], info = {};
  const STATES = { quiet: [0, false, 0], third: [0.4, false, 0], most: [0.7, false, 0], open: [1, true, 0], chase: [0.7, false, 1], silent: [-1, false, 0] };
  const SEC = 32;
  // rendered offline through the real engine; notes logged as they are written
  const render = async (d, [p, open, tens], full = false) => {
    const pg = await b.newPage(); pg.on('pageerror', (e) => errs.push(e.message));
    await pg.addInitScript((sec) => { const off = new OfflineAudioContext(2, 44100 * sec, 44100); Object.defineProperty(off, 'state', { get: () => 'running' }); off.resume = () => Promise.resolve(); window.__off = off; window.AudioContext = window.webkitAudioContext = function () { return off; }; }, SEC);
    await pg.goto(url, { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(200);
    const r = await pg.evaluate(async ([d, p, open, tens, sec, want]) => {
      G.frame = () => {}; Sound.setVolumes(1, 1, 1); Sound.init(); Sound.setBiome(d); Sound.setTension(tens, true); Sound.score.p = -2; Sound.score.log = []; Sound.setScore(p, open); clearInterval(Sound.score.timer);
      Sound.score.step = 0; Sound.scoreAhead(sec - 1);
      const buf = await window.__off.startRendering(), A = buf.getChannelData(0), B = buf.getChannelData(1);
      let peak = 0, sum = 0, bad = 0; for (let i = 0; i < A.length; i++) { const v = Math.max(Math.abs(A[i]), Math.abs(B[i])); if (!isFinite(v)) bad++; if (v > peak) peak = v; sum += A[i] * A[i]; }
      let wav = null; if (want) { const o = new Int16Array(A.length * 2); for (let i = 0; i < A.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, A[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, B[i])) * 32767; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); wav = btoa(s); }
      return { log: Sound.score.log, root: Sound.biomeInfo().root, peak, rms: 10 * Math.log10(sum / A.length + 1e-12), bad, wav };
    }, [d, p, open, tens, SEC, !!WAV || full]);
    await pg.close(); return r;
  };
  const parts = (r) => [...new Set(r.log.map((n) => n.part))].sort().join();
  const jobs = Object.entries(STATES).map(([k, s]) => [k, 1, s]).concat([2, 3, 4, 5, 6, 7, 8].map((d) => ['depth' + d, d, STATES.open]));
  const out = {}; await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const [k, d, s] = jobs.shift(); out[k] = await render(d, s); } }));
  const theme = (r) => r.log.filter((n) => n.part === 'theme' && n.s < 16).length;
  res.layers = parts(out.quiet) === 'pad,theme' && parts(out.third) === 'bass,pad,theme' && parts(out.most) === 'bass,harp,pad,theme' && parts(out.open) === 'bass,echo,harmony,harp,pad,theme';
  res.themeGrows = theme(out.quiet) < theme(out.third) && theme(out.third) < theme(out.most);
  res.chase = parts(out.chase) === 'chase,pad'; res.silence = out.silent.log.length === 0;
  const SC = [[0, 2, 4, 7, 9], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 3, 5, 7, 10], [0, 2, 3, 7, 8], [0, 1, 5, 7, 8], [0, 3, 7, 10, 2], [0, 3, 5, 7, 10]];
  res.inKey = [out.open, ...[2, 3, 4, 5, 6, 7, 8].map((d) => out['depth' + d])].every((r, i) => r.log.every((n) => { const st = 12 * Math.log2(n.f / r.root), k = ((Math.round(st) % 12) + 12) % 12; return Math.abs(st - Math.round(st)) < 0.02 && SC[i].includes(k); }));
  res.clean = Object.values(out).every((r) => !r.bad && r.peak < 0.98 && r.peak > 0.01);
  res.chaseCalm = out.chase.rms < out.most.rms + 5; // tense, not a jump scare
  res.builds = out.open.rms > out.quiet.rms + 0.5 && out.open.rms < out.quiet.rms + 9;
  for (const k in out) info[k] = `${out[k].rms.toFixed(1)}dB pk${out[k].peak.toFixed(2)}`;
  if (WAV) for (const k in out) { const pcm = Buffer.from(out[k].wav, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.writeFileSync(path.join(WAV, k + '.wav'), Buffer.concat([h, pcm])); }
  // live: the game drives it, and notes land on an even grid
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('echodeep.prologueSeen', 'true')); await p.goto(url); await p.waitForTimeout(400);
  await p.click('#btn-play'); await p.waitForTimeout(500);
  res.starts = await p.evaluate(() => { Sound.score.log = []; G.player.inv = 999; G.enemies = []; const ok = Sound.score.p === 0 && !Sound.score.open; G.levelShards = G.required - 1; return ok; }); // near the end: the harp gives a note on every step
  await p.waitForTimeout(6000);
  res.steady = await p.evaluate(() => { const L = Sound.score.log, len = 30 / 66; return L.length >= 10 && L.every((n) => { const k = (n.t - L[0].t) / len; return Math.abs(k - Math.round(k)) < 0.01; }); });
  res.follows = await p.evaluate(async () => { const w = () => new Promise((r) => setTimeout(r, 150)); G.levelShards = 2; await w(); const mid = Sound.score.p; const s = G.shards[0]; G.levelShards = G.required - 1; s.x = G.player.x; s.y = G.player.y; await w(); return mid === 0.5 && Sound.score.p === 1 && Sound.score.open; });
  res.death = await p.evaluate(async () => { G.player.hp = 1; G.player.inv = 0; G.damage({ x: 0, y: 0, type: 'lurker' }); await new Promise((r) => setTimeout(r, 2000)); return Sound.score.p === -1 && Sound.score.g.gain.value < 0.05; });
  res.menu = await p.evaluate(async () => { G.toMenu(); await new Promise((r) => setTimeout(r, 2500)); return Sound.score.p === 0.66 && Sound.score.g.gain.value > 0.5; });
  console.log(JSON.stringify(info)); console.log(JSON.stringify(res)); console.log('ERRORS', errs.join('\n') || 'none');
  console.log('ALL PASS:', Object.values(res).every(Boolean) && !errs.length); await b.close();
})();
