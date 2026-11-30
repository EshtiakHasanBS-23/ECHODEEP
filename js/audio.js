'use strict';
// ── Procedural audio engine: every sound is synthesized at runtime ───────
const Sound = (() => {
  let ctx = null, master, music, sfx, reverb, lp, noiseBuf;
  let tension = 0, tensionGain = null, droneFilter = null, bellTimer = null;
  // Each depth has its own key: the drone root sinks as you dive and the bells change
  // scale, register and density (bright major pentatonic near the surface, darker modes below).
  const BIOMES = [
    { root: 55.0, scale: [0, 2, 4, 7, 9], bell: 660, rate: 0.40 },  // 1 Twilight Shelf
    { root: 49.0, scale: [0, 2, 4, 7, 9], bell: 587, rate: 0.36 },  // 2 Kelp Catacombs
    { root: 43.65, scale: [0, 3, 5, 7, 10], bell: 523, rate: 0.33 }, // 3 Murmuring Dark
    { root: 41.2, scale: [0, 3, 5, 7, 10], bell: 440, rate: 0.28 },  // 4 Bone Gardens
    { root: 36.71, scale: [0, 2, 3, 7, 8], bell: 392, rate: 0.25 },  // 5 Pressure Vaults
    { root: 34.65, scale: [0, 1, 5, 7, 8], bell: 370, rate: 0.24 },  // 6 Choir of Teeth
    { root: 32.7, scale: [0, 3, 7, 10, 14], bell: 523, rate: 0.30 }, // 7 Abyssal Cathedral
    { root: 27.5, scale: [0, 3, 5, 7, 10], bell: 330, rate: 0.22 },  // 8 The Hollow Heart
  ];
  let biome = BIOMES[0], droneOsc = [], tensionOsc = null;
  const DRONE_RATIOS = [1, 1.5, 2.005, 0.995];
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
    music = ctx.createGain(); music.connect(master);
    sfx = ctx.createGain(); sfx.connect(master);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(3.8, 2.4);
    const revOut = ctx.createGain(); revOut.gain.value = 0.75;
    reverb.connect(revOut); revOut.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    apply();
    startMusic();
  }

  function impulse(dur, decay) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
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
    setTimeout(() => { try { fb.disconnect(); d.disconnect(); } catch (e) {} }, 5000);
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
    // bells
    bellTimer = setInterval(() => {
      if (!ok() || Math.random() > biome.rate) return;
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
  }
  // glide the music into a depth's key over a few seconds
  function setBiome(d) {
    biome = d <= BIOMES.length ? BIOMES[d - 1] : BIOMES[4 + ((d - 1) % 4)]; // endless cycles the deep four
    if (!ctx || !droneOsc.length) return;
    const t = ctx.currentTime;
    droneOsc.forEach((o, i) => o.frequency.setTargetAtTime(biome.root * DRONE_RATIOS[i], t, 1.2));
    if (tensionOsc) tensionOsc.frequency.setTargetAtTime(biome.root * 0.75, t, 1.2);
  }
  function biomeInfo() { return { root: biome.root, bell: biome.bell, osc: droneOsc.map((o) => o.frequency.value) }; }
  function setTension(v, instant) {
    if (!ctx || !tensionGain) return;
    tension = instant ? v : lerp(tension, v, 0.05);
    tensionGain.gain.setTargetAtTime(tension * 0.16, ctx.currentTime, instant ? 0.05 : 0.2);
    droneFilter.frequency.setTargetAtTime(280 + tension * 260, ctx.currentTime, instant ? 0.1 : 0.5);
  }

  return { init, setVolumes, ping, charge, collect, hurt, dash, growl, screech, beacon, heartbeat, flare, descend, death, victory, uiHover, uiClick, shardCall, stun, hiss, rumble, hush, crystal, setBiome, biomeInfo, setTension, get ready() { return ok(); } };
})();
