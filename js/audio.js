'use strict';
// ── Procedural audio engine: every sound is synthesized at runtime ───────
const Sound = (() => {
  let ctx = null, master, music, sfx, reverb, lp, noiseBuf;
  let tension = 0, tensionGain = null, droneFilter = null, bellTimer = null;
  let ambG = null, ambTimer = null, duckG = null, muffle = null, dreadGain = null, dreadFilter = null, dreadOsc = [], hiddenNow = false;
  // Each depth has its own key: the drone root sinks as you dive and the bells change
  // scale, register and density (bright major pentatonic near the surface, darker modes below).
  const BIOMES = [
    { root: 55.0, scale: [0, 2, 4, 7, 9], bell: 660, rate: 0.40, amb: 'shelf' }, // 1 Twilight Shelf
    { root: 49.0, scale: [0, 2, 4, 7, 9], bell: 587, rate: 0.36, amb: 'kelp' }, // 2 Kelp Catacombs
    { root: 43.65, scale: [0, 3, 5, 7, 10], bell: 523, rate: 0.33, amb: 'murmur' }, // 3 Murmuring Dark
    { root: 41.2, scale: [0, 3, 5, 7, 10], bell: 440, rate: 0.28, amb: 'bone' }, // 4 Bone Gardens
    { root: 36.71, scale: [0, 2, 3, 7, 8], bell: 392, rate: 0.25, amb: 'vault' }, // 5 Pressure Vaults
    { root: 34.65, scale: [0, 1, 5, 7, 8], bell: 370, rate: 0.24, amb: 'teeth' }, // 6 Choir of Teeth
    { root: 32.7, scale: [0, 3, 7, 10, 14], bell: 523, rate: 0.30, amb: 'cathedral' }, // 7 Abyssal Cathedral
    { root: 27.5, scale: [0, 3, 5, 7, 10], bell: 330, rate: 0.22, amb: 'heart' }, // 8 The Hollow Heart
  ];
  let biome = BIOMES[0], droneOsc = [], tensionOsc = null;
  const DRONE_RATIOS = [1, 1.5, 2.005, 0.995];
  const DREAD_RATIOS = [4, 4 * Math.pow(2, 1 / 12), 6.01];
  const vol = { master: 0.8, music: 0.6, sfx: 0.8 };

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(ctx.destination);
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.connect(comp);
    master = ctx.createGain(); master.connect(lp);
    // music → duck (dips under big hits) → muffle (closes while you hold still) → master
    music = ctx.createGain(); duckG = ctx.createGain(); muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.7;
    music.connect(duckG); duckG.connect(muffle); muffle.connect(master);
    sfx = ctx.createGain(); sfx.connect(master);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(3.8, 2.4);
    const revOut = ctx.createGain(); revOut.gain.value = 0.75;
    reverb.connect(revOut); revOut.connect(muffle); // the shared hall closes in too when you hide; dry SFX cues stay crisp
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    apply();
    startMusic();
  }

  function impulse(dur, decay) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    const env = new Float32Array(1025);
    for (let k = 0; k <= 1024; k++) env[k] = Math.pow(Math.max(0, 1 - k / 1023), decay);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      // envelope from a 1024-point table: Math.pow per sample cost ~200 ms on the first click
      for (let i = 0; i < len; i++) { const e = i * 1023 / len, k = e | 0, fr = e - k; d[i] = (Math.random() * 2 - 1) * (env[k] + (env[k + 1] - env[k]) * fr); }
    }
    return buf;
  }

  function apply() {
    if (!ctx) return;
    master.gain.value = vol.master;
    music.gain.value = vol.music * 0.9;
    sfx.gain.value = vol.sfx;
  }
  function setVolumes(m, mu, s) { vol.master = m; vol.music = mu; vol.sfx = s; apply(); }

  // output chain: gain -> panner -> sfx (+ reverb send)
  function out(pan = 0, v = 1, wet = 0.3) {
    const g = ctx.createGain(); g.gain.value = v;
    let node = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
      g.connect(p); node = p;
    }
    node.connect(sfx);
    if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; node.connect(w); w.connect(reverb); }
    return g;
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f, t, a, peak, d, dest, fEnd) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t + a + d);
    const g = ctx.createGain(); env(g, t, a, peak, d);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  function noise(t, dur, filterType, f, q, peak, dest, fEnd) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = filterType; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    const g = ctx.createGain(); env(g, t, Math.min(0.02, dur * 0.2), peak, dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  const ok = () => ctx && ctx.state === 'running';

  // ── SFX ───────────────────────────────────────────────────────────────
  function ping(size = 0, pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(pan, v, 0.55);
    // sonar echo tail
    const d = ctx.createDelay(1); d.delayTime.value = 0.24 + size * 0.22;
    const fb = ctx.createGain(); fb.gain.value = 0.42;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    d.connect(dl); dl.connect(fb); fb.connect(d); dl.connect(dest);
    const f = 1650 - size * 900;
    const len = 0.9 + size * 1.3;
    tone('sine', f, t, 0.006, 0.42, len, dest, f * 0.82);
    tone('sine', f * 2.01, t, 0.004, 0.09, len * 0.4, dest);
    tone('sine', f * 0.5, t, 0.01, 0.12 + size * 0.2, len * 0.8, dest, f * 0.4);
    tone('sine', f, t, 0.006, 0.25, len * 0.6, d, f * 0.82);
    if (size > 0.4) noise(t, 0.6 + size * 0.6, 'lowpass', 300, 1, 0.12 * size, dest, 80);
    if (size > 0.3) {
      // the release has body: a sub thump you feel, and a rush of displaced water
      const dry = out(pan, v, 0.15);
      tone('sine', 120, t, 0.004, 0.5 * size, 0.38, dry, 36);
      tone('triangle', 240, t, 0.002, 0.12 * size, 0.06, dry, 90); // transient click
      noise(t, 0.5 + size * 0.25, 'bandpass', 380, 1.4, 0.2 * size, dry, 3400);
    }
    if (size >= 0.98) {
      // full charge: a soft chord in this depth's key blooms under the echo
      const sc = biome.scale, base = biome.bell / 2, wet = out(pan, v, 0.9);
      [0, 2, 4].forEach((k, i) => tone('sine', base * Math.pow(2, sc[k % sc.length] / 12), t + 0.05 + i * 0.03, 0.12, 0.06, 1.8, wet));
    }
    setTimeout(() => { try { fb.disconnect(); d.disconnect(); } catch (e) {} }, 5000);
  }
  // murmur pocket: your ping, answered wrong: a breathy formant whisper and a detuned, falling echo
  function murmurEcho(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v, 0.8);
    noise(t, 0.9, 'bandpass', 620, 7, 0.22, d, 480); noise(t + 0.05, 0.8, 'bandpass', 1500, 9, 0.14, d, 1150);
    const f = 1650 * 0.94;
    tone('sine', f, t + 0.02, 0.01, 0.16, 0.9, d, f * 0.62); tone('sine', f * 1.013, t + 0.05, 0.01, 0.08, 0.8, d, f * 0.6);
  }
  // fallen light: a rising, choir-like sigh (two voices a fifth apart) and a glassy shimmer —
  // loud on purpose, it's the cry the Warden comes for
  function fallenSong(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v, 0.85), f = 220;
    for (const [r, pk] of [[1, 0.1], [1.5, 0.07], [2, 0.05]]) { tone('triangle', f * r, t, 0.25, pk, 1.6, d, f * r * 1.5); tone('sine', f * r * 1.007, t + 0.03, 0.3, pk * 0.6, 1.5, d, f * r * 1.52); }
    noise(t, 1.4, 'bandpass', 900, 5, 0.07, d, 2400);
    for (let i = 0; i < 6; i++) tone('sine', 1320 * Math.pow(1.122, i), t + 0.25 + i * 0.09, 0.005, 0.035, 0.5, d);
  }
  // kelp: a soft, leafy swish (loud when you dash through)
  function rustle(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v, 0.25);
    noise(t, 0.45, 'bandpass', 1400, 0.9, 0.32, d, 700);
    noise(t + 0.08, 0.35, 'highpass', 3000, 0.7, 0.12, d);
  }
  // bone field: a dry, clattering cascade of knocks
  function rattle(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v, 0.3), n = 10 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      const tt = t + i * (0.018 + Math.random() * 0.04) + Math.random() * 0.02, f = 700 + Math.random() * 1100;
      tone('triangle', f, tt, 0.001, 0.2 * (1 - i / n * 0.6), 0.05, d, f * 0.75);
      noise(tt, 0.025, 'bandpass', 3000 + Math.random() * 2000, 2, 0.1, d);
    }
  }
  // great bell: a creak of iron and a rising pre-hum (the tell), then the toll — a bronze
  // strike built from a real bell's partials (hum, prime, minor-third tierce, quint, nominal),
  // each decaying at its own rate so the sound blooms and then hangs in the vault
  function bellSwing(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v * 2, 0.5);
    for (let i = 0; i < 3; i++) { const tt = t + i * 0.38, f = 180 + i * 25; noise(tt, 0.22, 'bandpass', f * 4, 6, 0.05, d, f * 5); tone('triangle', f, tt, 0.04, 0.035, 0.2, d, f * 0.9); }
    tone('sine', 65.4, t + 0.4, 0.7, 0.05, 0.3, d);
  }
  function bellToll(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v * 0.7, 0.75), f = 130.8; // C3, the Cathedral's key
    noise(t, 0.06, 'bandpass', 2400, 1.2, 0.16, d); // the clapper's strike
    for (const [r, pk, dec] of [[0.5, 0.22, 7], [1, 0.2, 5], [1.19, 0.12, 3.5], [1.5, 0.08, 3], [2, 0.12, 2.6], [2.52, 0.05, 1.6], [3.01, 0.04, 1.2], [4.1, 0.025, 0.7]]) {
      tone('sine', f * r, t, 0.006, pk, dec, d);
      tone('sine', f * r * 1.004, t, 0.006, pk * 0.5, dec * 0.9, d); // a slow beat, the bronze's shimmer
    }
    tone('sine', 32.7, t, 0.05, 0.16, 3, d); // the vault itself answering
  }
  // vents: a building rumble (the tell), then a roaring, hissing eruption
  function ventRumble(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v, 0.35);
    noise(t, 1.2, 'lowpass', 70, 1.5, 0.16, d, 160);
    tone('sine', 38, t, 0.5, 0.12, 0.7, d, 46);
  }
  function ventErupt(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v, 0.5);
    tone('sine', 90, t, 0.005, 0.32, 0.6, d, 32);
    noise(t, 1.5, 'lowpass', 260, 1, 0.22, d, 90);
    noise(t + 0.05, 1.3, 'bandpass', 900, 1.2, 0.1, d, 2600); // the hiss of the column
    for (let i = 0; i < 7; i++) { const f = 260 + Math.random() * 500, tt = t + 0.1 + Math.random() * 1.1; tone('sine', f, tt, 0.003, 0.03, 0.08, d, f * 2); }
  }
  // continuous hum while a ping charges: rises in pitch and brightness, glints when full.
  // Driven every frame with the charge level (or -1 to stop); a watchdog fades it out if
  // the game stops calling (pause, death, a screen change).
  let hum = null;
  function chargeHum(c) {
    if (!ok()) return;
    const t = ctx.currentTime;
    if (c < 0) { if (hum) { hum.g.gain.setTargetAtTime(0.0001, t, 0.03); const h = hum; hum = null; clearTimeout(h.dog); setTimeout(() => { try { h.o1.stop(); h.o2.stop(); h.lfo.stop(); } catch (e) {} }, 300); } return; }
    if (!hum) {
      const g = ctx.createGain(); g.gain.value = 0.0001;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 3;
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
      const o2 = ctx.createOscillator(); o2.type = 'sine';
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 7; lg.gain.value = 0;
      lfo.connect(lg); lg.connect(g.gain);
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(out(0, 1, 0.25));
      o1.start(t); o2.start(t); lfo.start(t);
      hum = { g, f, o1, o2, lg, full: false, dog: 0 };
    }
    const base = biome.bell / 4;
    hum.o1.frequency.setTargetAtTime(base * (1 + c), t, 0.05);
    hum.o2.frequency.setTargetAtTime(base * 2 * (1 + c) * 1.003, t, 0.05);
    hum.f.frequency.setTargetAtTime(500 + c * 2600, t, 0.05);
    hum.g.gain.setTargetAtTime(0.008 + c * 0.03, t, 0.05);
    hum.lg.gain.setTargetAtTime(c >= 1 ? 0.018 : 0, t, 0.08); // a shimmer once full
    if (c >= 1 && !hum.full) { hum.full = true; const d = out(0, 1, 0.5); tone('sine', biome.bell * 2, t, 0.004, 0.09, 0.5, d); tone('sine', biome.bell * 3.01, t + 0.02, 0.004, 0.04, 0.35, d); }
    clearTimeout(hum.dog); hum.dog = setTimeout(() => chargeHum(-1), 160);
  }
  function charge(level) { // soft tick while charging
    if (!ok()) return;
    const t = ctx.currentTime;
    tone('sine', 300 + level * 500, t, 0.005, 0.05, 0.07, out(0, 2, 0.1));
  }
  function collect(n = 0) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
    const dest = out(0, 1, 0.6);
    const base = 660;
    for (let i = 0; i < 3; i++) {
      const semi = scale[(n + i * 2) % scale.length] + (i === 2 ? 12 : 0);
      tone('triangle', base * Math.pow(2, semi / 12), t + i * 0.075, 0.005, 0.22, 0.9, dest);
      tone('sine', base * 2 * Math.pow(2, semi / 12), t + i * 0.075, 0.005, 0.05, 0.5, dest);
    }
  }
  function hurt() {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(0, 1.8, 0.25);
    tone('sine', 140, t, 0.005, 0.8, 0.45, dest, 40);
    noise(t, 0.35, 'lowpass', 1600, 1, 0.5, dest, 200);
    tone('sawtooth', 90, t, 0.005, 0.12, 0.3, dest, 50);
    lp.frequency.cancelScheduledValues(t);
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.exponentialRampToValueAtTime(18000, t + 1.4);
  }
  function dash() {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.3, 'bandpass', 500, 2.5, 0.35, out(0, 7, 0.15), 2400);
  }
  function growl(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(pan, v * 0.55, 0.4);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 7;
    const lg = ctx.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(f.frequency);
    lfo.start(t); lfo.stop(t + 1.6);
    f.connect(dest);
    tone('sawtooth', 48, t, 0.25, 0.5, 1.2, f, 38);
    tone('sawtooth', 51.5, t, 0.3, 0.4, 1.2, f, 40);
  }
  function screech(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(pan, v * 5, 0.45);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3;
    f.connect(dest);
    tone('sawtooth', 520, t, 0.02, 0.35, 0.55, f, 140);
    tone('square', 530, t, 0.02, 0.1, 0.45, f, 120);
  }
  function beacon(pan = 0, v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(pan, v, 0.8);
    tone('sine', 196, t, 0.02, 0.32, 2.4, dest);
    tone('sine', 293.7, t + 0.02, 0.02, 0.18, 2.0, dest);
    tone('sine', 392.4, t + 0.04, 0.02, 0.08, 1.5, dest);
  }
  // singing crystal: glassy struck-bar bell (inharmonic partials), long reverb tail
  function crystal(pan = 0, v = 1, note = 0) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(pan, v, 0.9);
    const f = 659.3 * Math.pow(2, [0, 2, 4, 7, 9, 12][((note % 6) + 6) % 6] / 12); // E5 pentatonic
    tone('sine', f, t, 0.003, 0.2, 2.6, dest);
    tone('sine', f * 2.76, t, 0.002, 0.07, 1.1, dest);
    tone('sine', f * 5.4, t, 0.001, 0.03, 0.45, dest);
    tone('triangle', f * 0.5, t + 0.01, 0.01, 0.05, 1.8, dest);
  }
  function heartbeat(v = 1) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(0, v, 0.05);
    tone('sine', 62, t, 0.005, 0.7, 0.16, dest, 40);
    tone('sine', 58, t + 0.2, 0.005, 0.45, 0.16, dest, 38);
  }
  function flare() {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(0, 1, 0.3);
    tone('sine', 900, t, 0.005, 0.2, 0.12, dest, 300);
    noise(t + 0.05, 1.2, 'highpass', 3000, 0.5, 0.12, dest);
  }
  function descend() {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(0, 1, 0.8);
    noise(t, 2.2, 'lowpass', 2000, 1, 0.35, dest, 120);
    [0, 7, 12, 19].forEach((s, i) => tone('triangle', 220 * Math.pow(2, s / 12), t + i * 0.12, 0.02, 0.15, 2.5, dest));
  }
  function death() {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(0, 1, 0.9);
    tone('sine', 440, t, 0.01, 0.4, 3.0, dest, 55);
    tone('triangle', 330, t + 0.1, 0.01, 0.2, 3.0, dest, 40);
    noise(t, 2.5, 'lowpass', 1200, 1, 0.3, dest, 60);
  }
  function victory() {
    if (!ok()) return;
    const t = ctx.currentTime;
    const dest = out(0, 1, 0.9);
    [0, 4, 7, 11, 14, 19, 23, 26].forEach((s, i) => tone('triangle', 261.6 * Math.pow(2, s / 12), t + i * 0.14, 0.01, 0.2, 3.5, dest));
  }
  function uiHover() { if (!ok()) return; tone('sine', 1200, ctx.currentTime, 0.002, 0.04, 0.05, out(0, 1, 0)); }
  function uiClick() { if (!ok()) return; const t = ctx.currentTime; const d = out(0, 2, 0.3); tone('sine', 880, t, 0.003, 0.14, 0.12, d); tone('sine', 1320, t + 0.05, 0.003, 0.1, 0.2, d); }
  function shardCall(pan, v) { // faint twinkle so you can hear nearby shards
    if (!ok()) return;
    tone('sine', 2637 + Math.random() * 400, ctx.currentTime, 0.003, 0.05, 0.4, out(pan, v * 3, 0.7));
  }
  function hiss(pan = 0, v = 1) { // eel rattle: rapid filtered noise clicks
    if (!ok()) return;
    const t = ctx.currentTime;
    const d = out(pan, v * 2.5, 0.3);
    for (let i = 0; i < 9; i++) noise(t + i * 0.065, 0.04, 'bandpass', 4200 + Math.random() * 1500, 6, 0.35, d);
    noise(t, 0.6, 'highpass', 5000, 1, 0.08, d);
  }
  function rumble(pan = 0, v = 1) { // the Warden: sub-bass groan
    if (!ok()) return;
    const t = ctx.currentTime;
    const d = out(pan, v * 0.5, 0.6);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; f.connect(d);
    tone('sawtooth', 32, t, 0.6, 0.6, 2.2, f, 27);
    tone('sawtooth', 33.5, t, 0.7, 0.5, 2.2, f, 26);
    tone('sine', 65, t, 0.5, 0.25, 2.0, d, 52);
  }
  function hush() { // becoming hidden: soft breathy fade
    if (!ok()) return;
    const t = ctx.currentTime;
    const d = out(0, 1, 0.5);
    noise(t, 0.7, 'lowpass', 900, 0.7, 0.06, d, 200);
    tone('sine', 220, t, 0.15, 0.04, 0.6, d, 165);
  }
  function stun(pan, v) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const d = out(pan, v * 4, 0.4);
    tone('square', 220, t, 0.005, 0.12, 0.25, d, 880);
    noise(t, 0.3, 'bandpass', 1500, 4, 0.2, d);
  }

  // ── Music: generative drone + bells + tension pulse ───────────────────
  function startMusic() {
    const t = ctx.currentTime;
    droneFilter = ctx.createBiquadFilter(); droneFilter.type = 'lowpass'; droneFilter.frequency.value = 280; droneFilter.Q.value = 2;
    const dg = ctx.createGain(); dg.gain.value = 0.11;
    droneFilter.connect(dg); dg.connect(music);
    const dw = ctx.createGain(); dw.gain.value = 0.25; dg.connect(dw); dw.connect(reverb);
    droneOsc = [];
    DRONE_RATIOS.forEach((r) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = biome.root * r;
      droneOsc.push(o);
      const g = ctx.createGain(); g.gain.value = 0.25;
      o.connect(g); g.connect(droneFilter); o.start(t);
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const lg = ctx.createGain(); lg.gain.value = 140; lfo.connect(lg); lg.connect(droneFilter.frequency); lfo.start(t);
    // ocean hiss
    const ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 380;
    const ng = ctx.createGain(); ng.gain.value = 0.05;
    const nl = ctx.createOscillator(); nl.frequency.value = 0.08;
    const nlg = ctx.createGain(); nlg.gain.value = 0.035; nl.connect(nlg); nlg.connect(ng.gain); nl.start(t);
    ns.connect(nf); nf.connect(ng); ng.connect(music); ns.start(t);
    // tension: low throbbing pulse
    tensionGain = ctx.createGain(); tensionGain.gain.value = 0;
    const to = ctx.createOscillator(); to.type = 'triangle'; to.frequency.value = biome.root * 0.75; tensionOsc = to;
    const am = ctx.createGain(); am.gain.value = 0.5;
    const amo = ctx.createOscillator(); amo.frequency.value = 2.2;
    const amg = ctx.createGain(); amg.gain.value = 0.5; amo.connect(amg); amg.connect(am.gain);
    to.connect(am); am.connect(tensionGain); tensionGain.connect(music);
    to.start(t); amo.start(t);
    // dread: a detuned minor-second cluster an octave+ above the root. Silent when calm,
    // it swells and its filter opens as hunters close in (see setTension)
    dreadGain = ctx.createGain(); dreadGain.gain.value = 0;
    dreadFilter = ctx.createBiquadFilter(); dreadFilter.type = 'bandpass'; dreadFilter.frequency.value = 500; dreadFilter.Q.value = 1.4;
    dreadFilter.connect(dreadGain); dreadGain.connect(music);
    const dwet = ctx.createGain(); dwet.gain.value = 0.6; dreadGain.connect(dwet); dwet.connect(reverb);
    dreadOsc = [];
    for (const r of DREAD_RATIOS) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = biome.root * r;
      const vib = ctx.createOscillator(); vib.frequency.value = 0.15 + Math.random() * 0.2;
      const vg = ctx.createGain(); vg.gain.value = biome.root * r * 0.004; vib.connect(vg); vg.connect(o.frequency); vib.start(t);
      const g = ctx.createGain(); g.gain.value = 0.33; o.connect(g); g.connect(dreadFilter); o.start(t);
      dreadOsc.push(o);
    }
    startScore();
    // stray bells: a little chance around the written music
    bellTimer = setInterval(() => {
      if (!ok() || Math.random() > biome.rate * 0.3) return;
      const sc = biome.scale;
      const n = sc[Math.floor(Math.random() * sc.length)] + 12 * Math.floor(Math.random() * 2);
      const f = biome.bell * Math.pow(2, n / 12) * (tension > 0.5 ? Math.pow(2, 1 / 12) : 1);
      const bt = ctx.currentTime;
      const g = ctx.createGain(); g.gain.value = 0.5;
      const w = ctx.createGain(); w.gain.value = 1.0;
      g.connect(music); g.connect(w); w.connect(reverb);
      tone('sine', f, bt, 0.02, 0.05, 3.5, g);
      tone('sine', f * 3.01, bt, 0.01, 0.008, 1.5, g);
    }, 700);
    // ambience: each depth has its own sound-world of sparse, distant events
    ambG = ctx.createGain(); ambG.gain.value = 1.8; ambG.connect(music);
    const aw = ctx.createGain(); aw.gain.value = 0.8; ambG.connect(aw); aw.connect(reverb);
    ambTimer = setInterval(() => {
      if (!ok()) return;
      const set = AMB[biome.amb] || AMB.shelf;
      for (const [name, prob] of set) if (Math.random() < prob) { AMB_EV[name](); break; }
    }, 450);
  }

  // ── The score: one theme, assembled as you play ───────────────────────
  // A 64-step loop (8 bars of eighths) in the depth's own scale. How much of it sounds follows your
  // progress in the depth: first a three-note fragment over a pad, then more of the tune and a bass,
  // then a harp, and the whole theme in harmony once the Rift is open. When something hunts you the
  // tune stops and only a pulse is left, leaning on the note a semitone above the root.
  const THEME = [ // [scale degree, start step, length in steps], two bars each
    [[0, 0, 3], [2, 3, 1], [4, 4, 4], [3, 8, 2], [2, 10, 2], [1, 12, 4]],
    [[0, 0, 3], [2, 3, 1], [5, 4, 4], [4, 8, 2], [3, 10, 2], [2, 12, 4]],
  ];
  const CHORDS = [0, 3, 1, 2], HARP = [0, 1, 2, 3, 2, 1, 2, 1];
  const TEMPO = { shelf: 66, kelp: 63, murmur: 58, bone: 60, vault: 54, teeth: 62, cathedral: 52, heart: 50 };
  const score = { p: -1, open: false, step: 0, next: 0, g: null, log: null };
  const degree = (n) => { const sc = biome.scale, k = sc.length; return Math.pow(2, (sc[((n % k) + k) % k] + 12 * Math.floor(n / k)) / 12); };
  function startScore() {
    score.g = ctx.createGain(); score.g.gain.value = 0; score.g.connect(music);
    const w = ctx.createGain(); w.gain.value = 0.55; score.g.connect(w); w.connect(reverb);
    score.pad = ctx.createBiquadFilter(); score.pad.type = 'lowpass'; score.pad.frequency.value = 850; score.pad.connect(score.g);
    score.side = [-0.45, 0.45].map((x) => { if (!ctx.createStereoPanner) return score.g; const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(score.g); return p; });
    score.next = ctx.currentTime + 0.1; score.timer = setInterval(() => { if (ok()) scoreAhead(ctx.currentTime + (document.hidden ? 1.4 : 0.25)); }, 90);
    setScore(score.p, score.open);
  }
  // p: 0..1 progress in the depth, or -1 for silence (death)
  function setScore(p, open = false) {
    const was = score.p; score.p = p; score.open = open;
    if (!ctx || !score.g || (was === p && score.g.gain.value > 0)) return;
    if ((was < 0) !== (p < 0) || was === p) score.g.gain.setTargetAtTime(p < 0 ? 0 : 1, ctx.currentTime, p < 0 ? 0.35 : 1.2);
  }
  function scoreAhead(until) {
    if (score.next < ctx.currentTime - 0.3) score.next = ctx.currentTime + 0.05; // fell behind (tab asleep): carry on from now
    while (score.next < until) {
      if (score.p >= 0) scoreStep(score.step, score.next, 30 / TEMPO[biome.amb]);
      score.step = (score.step + 1) % 64; score.next += 30 / TEMPO[biome.amb];
    }
  }
  function scoreStep(s, t, len) {
    const { p, open } = score, hunted = tension > 0.5, R = biome.root, q = s >> 4, at = s & 15, ch = CHORDS[q];
    const say = (part, type, f, a, peak, d, dest) => { tone(type, f, t, a, peak, d, dest); if (score.log) score.log.push({ part, f, t, s }); };
    if (at === 0) for (const k of [0, 2, 4]) { say('pad', 'triangle', R * 4 * degree(ch + k), 1.3, hunted ? 0.02 : 0.034, len * 15, score.pad); tone('sine', R * 4 * degree(ch + k) * 1.004, t, 1.6, 0.02, len * 14, score.pad); }
    if (hunted) { // the chase: a driving pulse, every fourth one leaning up a semitone
      if (at % 2 === 0) { const f = R * 2 * (at % 8 === 6 ? Math.pow(2, 1 / 12) : 1); say('chase', 'triangle', f, 0.008, 0.075, len * 1.1, score.g); tone('sine', f * 2, t, 0.005, 0.035, len * 0.6, score.g); }
      return;
    }
    if (p >= 0.34 && (at % 8 === 0 || at % 8 === 5)) { const f = R * 2 * degree(ch); say('bass', 'sine', f, 0.02, at % 8 ? 0.1 : 0.17, len * 3, score.g); tone('triangle', f * 2, t, 0.02, 0.05, len * 2, score.g); }
    if (p >= 0.67 || open) say('harp', 'triangle', R * 8 * degree(ch + HARP[at % 8] * 2), 0.004, at % 4 ? 0.026 : 0.04, 0.75, score.side[at & 1]);
    const known = open ? 6 : p < 0.34 ? 3 : p < 0.67 ? 5 : 6;
    const sing = (n, up, peak, part) => { const f = R * 8 * degree(n + up); say(part, 'sine', f, 0.03, peak, len * 5, score.g); tone('triangle', f * 2, t, 0.01, peak * 0.16, len * 2.5, score.g); tone('sine', f * 3, t, 0.005, peak * 0.08, len, score.g); };
    if (q % 2 === 0 || open) for (let i = 0; i < known; i++) {
      const [n, at0] = THEME[q >> 1][i];
      if (at0 !== at) continue;
      if (q % 2 === 0) { sing(n, 0, 0.1, 'theme'); if (open) sing(n, 2, 0.05, 'harmony'); } else sing(n, biome.scale.length, 0.04, 'echo'); // answered an octave up
    }
  }

  // ── Ambience events (all quiet, panned, mostly reverb) ─────────────────
  const rp = () => (Math.random() * 2 - 1) * 0.8;
  function abus(pan, v) {
    const g = ctx.createGain(); g.gain.value = v;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(ambG); } else g.connect(ambG);
    return g;
  }
  const AMB_EV = {
    drip() { // a single drip into still water, sometimes a pair
      const t = ctx.currentTime, d = abus(rp(), 0.5), f = 900 + Math.random() * 900;
      tone('sine', f, t, 0.002, 0.05, 0.12, d, f * 2.2);
      if (Math.random() < 0.4) tone('sine', f * 1.2, t + 0.18 + Math.random() * 0.2, 0.002, 0.03, 0.1, d, f * 2.6);
    },
    whale() { // distant whale-song: a slow sliding moan, far away
      const t = ctx.currentTime, d = abus(rp(), 0.6), f = 140 + Math.random() * 90;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.45, t + 1.4); o.frequency.linearRampToValueAtTime(f * 0.9, t + 3.2);
      const h = ctx.createOscillator(); h.type = 'triangle'; h.frequency.setValueAtTime(f * 2, t); h.frequency.linearRampToValueAtTime(f * 2.9, t + 1.4); h.frequency.linearRampToValueAtTime(f * 1.8, t + 3.2);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      const hg = ctx.createGain(); hg.gain.value = 0.25;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
      o.connect(g); h.connect(hg); hg.connect(g); g.connect(lp); lp.connect(d);
      o.start(t); h.start(t); o.stop(t + 3.5); h.stop(t + 3.5);
    },
    swell() { // a slow surge of water overhead
      noise(ctx.currentTime, 3.2, 'lowpass', 160, 0.7, 0.06, abus(rp(), 1), 420);
    },
    creak() { // kelp stalks rubbing: a wobbling, woody low creak
      const t = ctx.currentTime, d = abus(rp(), 0.9), f = 70 + Math.random() * 40;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.3, t + 0.5); o.frequency.linearRampToValueAtTime(f * 0.95, t + 1.1);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 6;
      const g = ctx.createGain(); env(g, t, 0.25, 0.04, 0.9);
      o.connect(bp); bp.connect(g); g.connect(d); o.start(t); o.stop(t + 1.3);
    },
    bubbles() { // a short stream of rising bubbles
      const t = ctx.currentTime, d = abus(rp(), 0.65), n = 3 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) { const f = 500 + Math.random() * 700, tt = t + i * (0.05 + Math.random() * 0.07); tone('sine', f, tt, 0.003, 0.025, 0.06, d, f * 1.9); }
    },
    murmur() { // distant voices that are not quite voices: two formant bands breathing
      const t = ctx.currentTime, d = abus(rp(), 0.9), dur = 1.8 + Math.random() * 1.4;
      for (const [f, q] of [[480 + Math.random() * 200, 9], [1150 + Math.random() * 300, 11]]) noise(t, dur, 'bandpass', f, q, 0.07, d, f * (0.85 + Math.random() * 0.3));
    },
    clack() { // bone wind-chimes: a few hollow knocks
      const t = ctx.currentTime, d = abus(rp(), 0.5), n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { const tt = t + i * (0.09 + Math.random() * 0.16), f = 650 + Math.random() * 700; tone('triangle', f, tt, 0.001, 0.04, 0.07, d, f * 0.8); noise(tt, 0.02, 'highpass', 2500, 1, 0.02, d); }
    },
    groan() { // the vaults strain under the pressure: a long metallic groan
      const t = ctx.currentTime, d = abus(rp(), 1.0), f = 48 + Math.random() * 20;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.82, t + 2.6);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 12; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(900, t + 1.3); bp.frequency.exponentialRampToValueAtTime(380, t + 2.6);
      const g = ctx.createGain(); env(g, t, 0.6, 0.07, 2.2);
      o.connect(bp); bp.connect(g); g.connect(d); o.start(t); o.stop(t + 2.9);
    },
    thud() { // something heavy settles far away
      const t = ctx.currentTime, d = abus(rp(), 0.8);
      tone('sine', 70, t, 0.01, 0.12, 0.8, d, 34); noise(t, 0.5, 'lowpass', 200, 1, 0.04, d, 60);
    },
    choir() { // a distant choir holds a chord in the depth's key
      const t = ctx.currentTime, d = abus(rp() * 0.5, 0.5), sc = biome.scale, base = biome.bell / 2, dur = 3 + Math.random() * 2;
      [0, 2, 4].forEach((k) => {
        const f = base * Math.pow(2, sc[k % sc.length] / 12);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        const v = ctx.createOscillator(); v.frequency.value = 4.5 + Math.random(); const vg = ctx.createGain(); vg.gain.value = f * 0.006; v.connect(vg); vg.connect(o.frequency);
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + Math.random() * 300; bp.Q.value = 3;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.025, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(bp); bp.connect(g); g.connect(d); o.start(t); v.start(t); o.stop(t + dur + 0.1); v.stop(t + dur + 0.1);
      });
    },
    vent() { // a hydrothermal vent breathes: rumbling, hissing exhale
      const t = ctx.currentTime, d = abus(rp(), 0.8);
      noise(t, 2.4, 'lowpass', 90, 1, 0.09, d, 220); noise(t + 0.2, 2, 'bandpass', 1800, 2, 0.025, d, 900);
    },
    pulse() { // the Heart: a slow, enormous double beat far below
      const t = ctx.currentTime, d = abus(0, 0.6);
      tone('sine', 52, t, 0.01, 0.13, 0.35, d, 34); tone('sine', 48, t + 0.32, 0.01, 0.09, 0.4, d, 30);
    },
  };
  // [event, chance per 450 ms tick]; the first that hits plays. Kept sparse: a place, not a soundtrack
  const AMB = {
    shelf: [['whale', 0.025], ['swell', 0.04], ['drip', 0.05]],
    kelp: [['creak', 0.06], ['bubbles', 0.07], ['drip', 0.03]],
    murmur: [['murmur', 0.05], ['drip', 0.06], ['whale', 0.01]],
    bone: [['clack', 0.07], ['drip', 0.05], ['swell', 0.015]],
    vault: [['groan', 0.035], ['thud', 0.025], ['drip', 0.05]],
    teeth: [['choir', 0.025], ['clack', 0.03], ['murmur', 0.02]],
    cathedral: [['vent', 0.03], ['choir', 0.015], ['drip', 0.07]],
    heart: [['pulse', 0.08], ['vent', 0.02], ['choir', 0.01]],
  };
  // glide the music into a depth's key over a few seconds
  function setBiome(d) {
    biome = d <= BIOMES.length ? BIOMES[d - 1] : BIOMES[4 + ((d - 1) % 4)]; // endless cycles the deep four
    if (!ctx || !droneOsc.length) return;
    const t = ctx.currentTime;
    droneOsc.forEach((o, i) => o.frequency.setTargetAtTime(biome.root * DRONE_RATIOS[i], t, 1.2));
    if (tensionOsc) tensionOsc.frequency.setTargetAtTime(biome.root * 0.75, t, 1.2);
    dreadOsc.forEach((o, i) => o.frequency.setTargetAtTime(biome.root * DREAD_RATIOS[i], t, 1.2));
  }
  function biomeInfo() { return { root: biome.root, bell: biome.bell, osc: droneOsc.map((o) => o.frequency.value) }; }
  function setTension(v, instant) {
    if (!ctx || !tensionGain) return;
    tension = instant ? v : lerp(tension, v, 0.05);
    tensionGain.gain.setTargetAtTime(tension * 0.16, ctx.currentTime, instant ? 0.05 : 0.2);
    droneFilter.frequency.setTargetAtTime(280 + tension * 260, ctx.currentTime, instant ? 0.1 : 0.5);
    if (dreadGain) {
      const k = Math.max(0, tension - 0.3) / 0.7;
      dreadGain.gain.setTargetAtTime(Math.pow(k, 1.5) * 0.05, ctx.currentTime, instant ? 0.08 : 0.6);
      dreadFilter.frequency.setTargetAtTime(380 + k * 1500, ctx.currentTime, instant ? 0.1 : 0.8);
    }
  }
  // holding still: the world's music closes in, as if you were holding your breath
  function setHidden(h) {
    if (!ctx || !muffle || h === hiddenNow) return;
    hiddenNow = h;
    muffle.frequency.setTargetAtTime(h ? 750 : 18000, ctx.currentTime, h ? 0.25 : 0.12);
  }
  // dip the music under a big moment, then let it breathe back
  function duck(depth = 0.35, dur = 1) {
    if (!ok() || !duckG) return;
    const t = ctx.currentTime, g = duckG.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(depth, t + 0.04); g.setTargetAtTime(1, t + 0.1, dur / 3);
  }
  // the Rift opening: a sub boom, a rising rush of water, then an open chord in the depth's key
  function riftOpen(final = false) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(0, 0.9, 0.9);
    duck(0.2, 2.5);
    tone('sine', 70, t, 0.01, 0.9, 1.6, d, 28);
    noise(t, 1.1, 'bandpass', 220, 1.2, 0.35, d, 2600);
    const root = biome.bell / 2, ch = final ? [0, 4, 7, 12, 16] : [0, 7, 12, 15, 19];
    ch.forEach((n, i) => {
      const f = root * Math.pow(2, n / 12);
      tone('sine', f, t + 0.35 + i * 0.06, 0.5, 0.16 - i * 0.02, 3.2, d);
      tone('triangle', f * 2.003, t + 0.4 + i * 0.06, 0.6, 0.03, 2.6, d);
    });
  }
  // a shard's gem landing in the HUD: a small glassy tick that climbs with the count
  // a song finished: a short rising phrase that resolves, with a soft low root under it
  // a low sung vowel: two detuned voices through two formants, climbing a scale as n rises
  function voice(pan = 0, v = 1, n = 0) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(pan, v * 1.6, 0.9);
    const f = 146.8 * Math.pow(2, [0, 3, 5, 7, 10, 12, 15, 17][clamp(n, 0, 7)] / 12);
    tone('triangle', f, t, 0.12, 0.2, 1.3, d); tone('triangle', f * 1.006, t, 0.16, 0.16, 1.4, d);
    tone('sine', f * 2, t, 0.14, 0.1, 1.1, d); tone('sine', f * 3, t + 0.03, 0.12, 0.05, 0.9, d); tone('sine', f / 2, t, 0.08, 0.14, 1.2, d);
  }
  function songDone() {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(0, 2.6, 0.6);
    [0, 4, 7, 12].forEach((n, i) => { const f = 523.25 * Math.pow(2, n / 12); tone('sine', f, t + i * 0.11, 0.005, 0.13, i === 3 ? 1.1 : 0.45, d); tone('triangle', f * 2, t + i * 0.11, 0.005, 0.025, 0.3, d); });
    tone('sine', 130.8, t, 0.03, 0.12, 1.2, d);
  }
  function gemLand(n = 1) {
    if (!ok()) return;
    const t = ctx.currentTime, d = out(0.55, 2.2, 0.5);
    const f = 1320 * Math.pow(2, ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n - 1)] || 0) / 12);
    tone('sine', f, t, 0.003, 0.14, 0.35, d);
    tone('sine', f * 2.76, t, 0.002, 0.04, 0.16, d);
  }

  return { init, setVolumes, ping, charge, chargeHum, ventRumble, ventErupt, bellSwing, bellToll, fallenSong, rattle, rustle, murmurEcho, voice, songDone, collect, hurt, dash, growl, screech, beacon, heartbeat, flare, descend, death, victory, uiHover, uiClick, shardCall, stun, hiss, rumble, hush, crystal, setBiome, biomeInfo, setTension, setHidden, setScore, scoreAhead, score, duck, riftOpen, gemLand, ambEvent: (n) => ok() && AMB_EV[n] && AMB_EV[n](), ambSolo: () => { clearInterval(bellTimer); clearInterval(ambTimer); music.disconnect(); ambG.disconnect(); ambG.connect(master); }, ambInfo: () => ({ biome: biome.amb, events: (AMB[biome.amb] || []).map((e) => e[0]) }), mixInfo: () => ({ hum: hum ? hum.g.gain.value : 0, muffleHz: muffle ? muffle.frequency.value : null, duck: duckG ? duckG.gain.value : null, dread: dreadGain ? dreadGain.gain.value : null }), get ready() { return ok(); } };
})();
