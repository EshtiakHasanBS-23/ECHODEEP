'use strict';
// ── ECHODEEP — main game ────────────────────────────────────────────────
const FINAL_DEPTH = 8;
const DEPTHS = [
  { name: 'The Twilight Shelf', m: 200, wall: '110,225,255', bg: ['#06182a', '#01050b'] },
  { name: 'Kelp Catacombs', m: 640, wall: '110,255,210', bg: ['#04201f', '#010708'] },
  { name: 'The Murmuring Dark', m: 1180, wall: '120,190,255', bg: ['#061331', '#01030b'] },
  { name: 'Bone Gardens', m: 1900, wall: '200,215,255', bg: ['#0f1328', '#020309'] },
  { name: 'Pressure Vaults', m: 2700, wall: '160,150,255', bg: ['#120d30', '#03020a'] },
  { name: 'The Choir of Teeth', m: 3600, wall: '255,150,200', bg: ['#220a24', '#060108'] },
  { name: 'Abyssal Cathedral', m: 4800, wall: '255,190,140', bg: ['#25120b', '#070302'] },
  { name: 'The Hollow Heart', m: 6200, wall: '255,225,160', bg: ['#2a1d08', '#080502'] },
];
function depthInfo(d) {
  if (d <= DEPTHS.length) return DEPTHS[d - 1];
  return { name: `Endless Depths ${d - FINAL_DEPTH}`, m: 6200 + (d - FINAL_DEPTH) * 1100, wall: '140,255,255', bg: ['#0b0b16', '#000000'] };
}
// Past the Heart the sea folds two places into one: the walls, backdrop and sound of `home`, with
// the light and the inhabitants of `guest`. A run visits all eight homes before any repeats.
const HOMES = ['Shelf', 'Catacombs', 'Halls', 'Terraces', 'Vaults', 'Jaws', 'Cathedral', 'Hollow'];
const GUESTS = { 2: 'Overgrown', 3: 'Murmuring', 4: 'Bone-Strewn', 5: 'Boiling', 7: 'Tolling', 8: 'Mourning' };
function endlessBlend(d, run) {
  const key = (run.daily ? 'daily' + run.daily : 'run' + (run.fold = run.fold || (Math.random() * 1e9) | 0));
  const n = d - FINAL_DEPTH - 1;
  const deal = (list, tag) => { const r = mulberry32(hashStr(tag + key)); r(); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const home = deal([1, 2, 3, 4, 5, 6, 7, 8], 'home:')[n % 8], guests = deal(Object.keys(GUESTS).map(Number), 'guest:');
  // dealt in turn, so two depths in a row never share a guest; one that is already at home steps aside
  const guest = guests[n % 6] === home ? guests[(n + 3) % 6] : guests[n % 6];
  return { home, guest };
}

// Unlockable creature forms (cosmetic) — earned by milestones
const FORMS = [
  { id: 'tide', name: 'Tidelight', glow: '90,200,255', core: '170,240,255', mid: '#bdf3ff', edge: '#3fb6e8', need: 'Always yours', ok: () => true },
  { id: 'ember', name: 'Ember', glow: '255,150,80', core: '255,210,160', mid: '#ffd9b0', edge: '#e8743f', need: 'Reach depth 3', ok: (b) => b.depth >= 3 },
  { id: 'verdant', name: 'Verdant', glow: '110,255,160', core: '190,255,210', mid: '#c8ffd9', edge: '#2fc86a', need: 'Reach depth 5', ok: (b) => b.depth >= 5 },
  { id: 'orchid', name: 'Orchid', glow: '210,130,255', core: '240,200,255', mid: '#ecd0ff', edge: '#9a4fe8', need: 'Reach depth 7', ok: (b) => b.depth >= 7 },
  { id: 'heart', name: 'Heartsong', glow: '255,210,110', core: '255,240,200', mid: '#fff0c8', edge: '#e8a93f', need: 'Reach the Hollow Heart', ok: (b) => (b.wins || 0) > 0 },
  { id: 'void', name: 'Voidglass', glow: '190,200,255', core: '255,255,255', mid: '#f4f6ff', edge: '#6a78b0', need: 'Reach Endless Depths 2', ok: (b) => b.depth >= 10 },
];

// Codex: entries unlock the first time the player actually encounters them
const CODEX = [
  { id: 'shard', name: 'Echo Shard', col: '150,255,240', how: 'Reveal one with a ping', lore: 'Splinters of the old sunlight, frozen when the Heart swallowed the sea. They still hum faintly — listen and they answer.' },
  { id: 'drifter', name: 'Drifter', col: '255,130,220', how: 'Reveal a jellyfish', lore: 'Harmless by intent, cruel by nature. Drifters glow because they have forgotten how not to. Their stings remember everything.' },
  { id: 'lurker', name: 'Lurker', col: '255,110,70', how: 'Reveal an anglerfish', lore: 'It hangs a false shard before its teeth and waits for anything that sings. It hears a ping three caverns away.' },
  { id: 'current', name: 'Deep Current', col: '160,200,255', how: 'Swim into a current', lore: 'The trench breathes downward. Every current flows toward the Heart — as if the dark itself wants you to arrive.' },
  { id: 'eel', name: 'Ribbon Eel', col: '140,255,160', how: 'Meet an eel (depth 3+)', lore: 'Blind and patient, it tastes the water for the tremor of a hurried swimmer. The still survive; the frantic feed it.' },
  { id: 'shade', name: 'Shade', col: '180,140,255', how: 'Meet a Shade (depth 4+)', lore: 'Not a creature of the dark — a piece of it. A Shade drinks light the way others drink water. Be still, be dim, be nothing.' },
  { id: 'crystal', name: 'Singing Crystal', col: '190,225,255', how: 'Make a crystal ring (depth 2+)', lore: 'The trench remembers every song sung in it, and keeps the best ones in glass. Strike one with your voice and it sings back — loud enough for everything that hunts.' },
  { id: 'murmur', name: 'Murmur Pocket', col: '185,165,255', how: 'Wake a murmur pocket (depth 3)', lore: 'The Dark has listened so long it learned to answer. Sing into it and something sings back, wearing your light.' },
  { id: 'kelp', name: 'Kelp Bed', col: '110,230,170', how: 'Hide in a kelp bed (depth 2)', lore: 'The kelp grows toward a sun it has never seen. It hides anything small enough to sway with it — until something tears through.' },
  { id: 'bones', name: 'Bone Field', col: '225,232,255', how: 'Rattle a bone field (depth 4)', lore: 'The Gardens are where the trench keeps what it has finished with. Brush them and they speak — to you, and to everything listening.' },
  { id: 'vent', name: 'Hydrothermal Vent', col: '255,160,100', how: 'Watch a vent erupt (depth 5+)', lore: 'The trench floor still remembers fire. Its chimneys exhale light and thunder on a slow breath — a lantern for the patient, a summons for everything that hunts.' },
  { id: 'bell', name: 'Great Bell', col: '255,200,140', how: 'Hear a great bell toll (depth 7)', lore: 'Someone hung these in the vault long before the sea came down. They still keep the hours of a congregation that drowned — and while they toll, the whole cathedral is deaf.' },
  { id: 'fallen', name: 'Fallen Light', col: '255,215,170', how: 'Take a fallen light (depth 8)', lore: 'You are not the first to sing your way down. Their shells lie where the Heart let them fall, each keeping one last ember. It will warm you — and it will sing as it goes.' },
  { id: 'rift', name: 'The Rift', col: '190,140,255', how: 'Find a Rift', lore: 'Wounds in the trench floor that open only to a full song of shards. Each leads deeper than the last.' },
  { id: 'warden', name: 'The Warden', col: '255,220,190', how: 'Reach the Hollow Heart', lore: 'What remains of the first thing the Heart devoured. It swims through stone, deaf to everything but your voice.' },
  { id: 'heart', name: 'The Heartstone', col: '255,215,120', how: 'Touch the Heartstone', lore: 'Every light the sea ever made, compressed into one stone. Touch it, and for a moment, the whole trench sings back.' },
];

// Endless-mode twists: one per depth beyond the Heart
const MUTATORS = [
  { id: 'swarm', name: 'The Bloom', desc: 'The drifters are breeding.' },
  { id: 'hunters', name: 'Hunting Season', desc: 'More lures glow in the dark.' },
  { id: 'eclipse', name: 'The Eclipse', desc: 'Shades gather where light is scarce.' },
  { id: 'eels', name: 'Eel Nest', desc: 'The water trembles with ribbons.' },
  { id: 'riptide', name: 'Riptide Depths', desc: 'The currents run wild.' },
  { id: 'shardrich', name: 'Shard Storm', desc: 'Old sunlight lies scattered everywhere.' },
  { id: 'quiet', name: 'The Hush', desc: 'The hunters hear half as far — and move faster.' },
  { id: 'glowsea', name: 'Lantern Sea', desc: 'The rock glows on its own. So do you: there is no hiding.' },
];

const UPGRADES = [
  { id: 'lungs', name: 'Resonant Lungs', icon: '◎', desc: 'Pings travel 25% farther.', max: 3, apply: (s) => (s.pingR *= 1.25) },
  { id: 'hush', name: 'Hushed Voice', icon: '◌', desc: 'Your pings are 25% quieter to predators.', max: 3, apply: (s) => (s.noise *= 0.75) },
  { id: 'shell', name: 'Nacre Shell', icon: '♥', desc: '+1 max health, and heal fully.', max: 3, apply: (s, G) => { s.maxHp += 1; if (G.player) G.player.hp = s.maxHp; } },
  { id: 'fins', name: 'Silken Fins', icon: '≋', desc: 'Swim 14% faster.', max: 3, apply: (s) => (s.speed *= 1.14) },
  { id: 'memory', name: 'Echo Memory', icon: '◐', desc: 'Revealed walls and creatures linger 45% longer.', max: 3, apply: (s) => (s.decay *= 0.69) },
  { id: 'lantern', name: 'Lantern Gland', icon: '✺', desc: 'Your own glow lights 40% more of the cave.', max: 3, apply: (s) => (s.glowR *= 1.4) },
  { id: 'flares', name: 'Spore Pouch', icon: '✦', desc: '+1 flare at every depth.', max: 3, apply: (s) => (s.flares += 1) },
  { id: 'riptide', name: 'Riptide', icon: '➤', desc: 'Dash recharges 35% faster.', max: 2, apply: (s) => (s.dashCd *= 0.65) },
  { id: 'magnet', name: 'Shard Song', icon: '◆', desc: 'Shards drift toward you and sing louder.', max: 2, apply: (s) => (s.magnet += 70) },
  { id: 'regen', name: 'Regrowth', icon: '❀', desc: 'Heal 1 at the start of every depth.', max: 1, apply: (s) => (s.regen += 1) },
  { id: 'double', key: true, name: 'Twin Echo', icon: '◉', desc: 'Every ping repeats silently a moment later.', max: 1, apply: (s) => (s.doubleEcho = true) },
  { id: 'sense', name: 'Predator Sense', icon: '☍', desc: 'Nearby hunters shimmer faintly, even in darkness.', max: 1, apply: (s) => (s.sense = true) },
  { id: 'choir', key: true, name: 'Glass Choir', icon: '❖', desc: 'Singing Crystals ring twice as long, and their song stuns hunters close by.', max: 1, apply: (s) => (s.choir = true) },
  { id: 'shock', name: 'Thunderclap', icon: 'ϟ', desc: 'Fully charged pings stun predators in a much wider radius.', max: 1, apply: (s) => (s.stunR = 260) },
  // adaptations (key: true): they change how you play instead of raising a number. Every choice offers one.
  { id: 'needle', key: true, name: 'Needle Rush', icon: '➹', desc: 'Dash THROUGH a hunter to stun it. A hit gives your dash straight back.', max: 1, apply: (s) => (s.needle = true) },
  { id: 'skin', key: true, name: 'Shed Skin', icon: '❏', desc: 'Dashing leaves a glowing skin behind. For a moment, hunters believe it is you.', max: 1, apply: (s) => (s.skin = true) },
  { id: 'listen', key: true, name: 'Listening Skin', icon: '◍', desc: 'While you are hidden, the cave around you slowly maps itself, in silence.', max: 1, apply: (s) => (s.listen = true) },
  { id: 'chorus', key: true, name: 'Shard Chorus', icon: '✧', desc: 'Every shard you take sends out a silent ping and refills your dash.', max: 1, apply: (s) => (s.chorus = true) },
  { id: 'seed', key: true, name: 'Seed Burst', icon: '✹', desc: 'Flares burst as they die, or when a Shade eats one, stunning hunters nearby.', max: 1, apply: (s) => (s.seed = true) },
  { id: 'cry', key: true, name: 'Last Cry', icon: '✷', desc: 'When something wounds you, your cry stuns every hunter close by.', max: 1, apply: (s) => (s.cry = true) },
];

const Input = {
  keys: {}, pressed: {}, mouse: { x: 0, y: 0, down: false, used: false },
  init(canvas) {
    window.addEventListener('keydown', (e) => {
      if (G.state === 'play' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.keys[e.code]) this.pressed[e.code] = true;
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouse.down = false; if (G.state === 'play') G.pause(); });
    canvas.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.used = true; });
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (e.button === 0) { this.mouse.down = true; this.pressed.Mouse0 = true; }
      if (e.button === 2) this.pressed.Mouse2 = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  },
  endFrame() { this.pressed = {}; },
  rumble(strength, ms) {
    try {
      const gp = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).find((g) => g && g.connected);
      if (gp && gp.vibrationActuator) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
    } catch (e) { /* unsupported */ }
  },
  // ── Gamepad: buttons are mapped onto the same key codes the game reads ──
  pad: { keys: {}, prev: {}, ax: 0, ay: 0, active: false },
  touch: { ax: 0, ay: 0 },
  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && Array.from(pads).find((g) => g && g.connected);
    const P = this.pad;
    P.prev = P.keys; P.keys = {};
    if (!gp) { P.ax = P.ay = 0; return; }
    const b = (i) => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
    let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) ay = -1; if (b(13)) ay = 1;
    const m = Math.hypot(ax, ay);
    P.ax = m > 0.22 ? ax : 0; P.ay = m > 0.22 ? ay : 0;
    const K = P.keys;
    if (b(0)) K.Space = true;                       // A: ping (hold to charge)
    if (b(1) || b(5) || b(7)) K.ShiftLeft = true;   // B / RB / RT: dash
    if (b(2) || b(4) || b(6)) K.KeyF = true;        // X / LB / LT: flare
    if (b(9)) K.Escape = true;                      // Start: pause
    if (ay < -0.6) K.NavUp = true; if (ay > 0.6) K.NavDown = true;
    if (ax < -0.6) K.NavLeft = true; if (ax > 0.6) K.NavRight = true;
    for (const k in K) if (!P.prev[k]) { this.pressed[k] = true; P.active = true; }
    if (P.ax || P.ay) { P.active = true; this.mouse.used = false; }
    if (K.KeyF && !P.prev.KeyF) this.mouse.used = false;
  },
  down(...codes) { return codes.some((c) => this.keys[c] || this.pad.keys[c]); },
  hit(...codes) { return codes.some((c) => this.pressed[c]); },
};

const G = {
  state: 'menu',
  settings: Object.assign({ master: 0.8, music: 0.6, sfx: 0.8, shake: true, hints: true, map: true, fx: true }, Store.get('settings', {})),
  best: Store.get('best', { depth: 0, score: 0 }),
  fx: new Particles(),
  pings: [], enemies: [], shards: [], flares: [], flora: [], crystals: [], vents: [], bones: [], kelp: [], murmurs: [],
  cam: { x: 0, y: 0, shake: 0 },
  time: 0, flash: 0, slowmo: 1, hintQueue: [], hintsShown: {},
  plankton: [],

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    Input.init(this.canvas);
    Post.init(this.canvas); Post.apply(this.settings.fx !== false);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    for (let i = 0; i < 170; i++) this.plankton.push({ x: rnd(-1000, 1000), y: rnd(-700, 700), z: rnd(0.3, 1), t: rnd(10), lit: 0 });
    UI.init();
    Sound.setVolumes(this.settings.master, this.settings.music, this.settings.sfx);
    this.startMenuScene();
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.frame(dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  },

  resize() {
    this.w = window.innerWidth; this.h = window.innerHeight;
    // render at the screen's native density (sharp on Retina), but keep the backing store under
    // ~8.3 MP (4K) so very large windows stay fast
    const native = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = Math.min(native, Math.sqrt(8.3e6 / (this.w * this.h)));
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px'; this.canvas.style.height = this.h + 'px';
    Post.resize(this.w, this.h, this.dpr);
    this.zoom = Math.sqrt((this.w * this.h) / (1240 * 760));
    this.zoom = clamp(this.zoom, 0.55, 2.6);
    // vignette overlay
    const v = document.createElement('canvas');
    v.width = 512; v.height = 512;
    const g = v.getContext('2d');
    const gr = g.createRadialGradient(256, 256, 120, 256, 256, 360);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.85)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    this.vignette = v;
  },

  // ── Scenes ────────────────────────────────────────────────────────────
  startMenuScene() {
    this.state = 'menu'; Sound.setBiome(1); Sound.setScore(0.66); // back to the surface key
    this.hintQueue = [];
    this.finaleT = 0; this.zoomMul = 1; this.slowmo = 1; this.slowT = 0; this.pendingEcho = null;
    Sound.setTension(0, true); Sound.setHidden(false);
    this.run = null;
    this.player = null;
    this.depthCfg = depthInfo(3);
    const mseed = (Math.random() * 1e9) | 0;
    this.level = new Level(3, mseed);
    const lv = this.level;
    Rock.build(lv, this.depthCfg.wall, mseed);
    this.goal = null; this.stones = []; this.star = null; this.pings = []; this.enemies = []; this.shards = []; this.flares = []; this.rift = null; this.currents = []; this.vents = []; this.bones = []; this.kelp = []; this.murmurs = []; this.bells = []; this.tollMask = 0; this.fallen = [];
    const s = lv.startTile;
    this.menuCam = { x: (s % lv.W) * lv.S, y: Math.floor(s / lv.W) * lv.S, t: 0, pingT: 0.3 };
    Object.assign(this.cam, { x: this.menuCam.x, y: this.menuCam.y, lx: 0, ly: 0, kx: 0, ky: 0, kvx: 0, kvy: 0 });
    for (const p of lv.spawnPoints(14, 4, 200, 1)) this.enemies.push(new Drifter(p.x, p.y));
    for (const p of lv.spawnPoints(4, 20, 500, 2)) this.enemies.push(new Lurker(p.x, p.y, 3));
    for (const p of lv.spawnPoints(10, 4, 300, 1)) this.shards.push(new Shard(p.x, p.y));
    this.makeFlora(3);
    UI.show('menu');
  },

  newRun(daily = false) {
    Sound.init();
    const dkey = daily ? todayKey() : null;
    this.run = {
      daily: dkey, rng: dkey ? mulberry32(hashStr('upg:' + dkey)) : null, killer: null,
      depth: 1, score: 0, shards: 0, time: 0, pings: 0, hits: 0, kills: 0,
      gentle: !daily && this.settings.difficulty === 'gentle',
      stats: { maxHp: !daily && this.settings.difficulty === 'gentle' ? 5 : 3, pingR: 440, noise: !daily && this.settings.difficulty === 'gentle' ? 0.8 : 1, speed: 1, decay: 0.34, glowR: 125, flares: !daily && this.settings.difficulty === 'gentle' ? 3 : 2, dashCd: 1.3, magnet: 0, regen: !daily && this.settings.difficulty === 'gentle' ? 1 : 0, doubleEcho: false, sense: false, stunR: 150 },
      taken: {}, deeds: {}, songs: [], gifts: [],
    };
    this.hintsShown = Object.assign({}, Store.get('hintsSeen', {}));
    this.hintQueue = [];
    this.player = null;
    this.slowmo = 1;
    const gift = daily ? null : Songs.gift();
    if (gift && gift.mut) { const u = UPGRADES.find((x) => x.id === gift.mut); this.run.taken[u.id] = 1; u.apply(this.run.stats, this); }
    if (gift && gift.id === 'choice') { // Inheritance: choose an adaptation, then begin at depth 1
      this.run.depth = 0; this.state = 'upgrade';
      UI.upgrades(this.rollUpgrades(true)); return;
    }
    this.startDepth(1);
  },

  has(id) { return !!(this.muts && this.muts.some((m) => m.id === id)); },

  startDepth(d) {
    const run = this.run;
    run.depth = d;
    const cfg = (this.depthCfg = depthInfo(d));
    // which places this depth is made of: one of the eight, or past the Heart, two of them
    const blend = (this.blend = d > FINAL_DEPTH ? this.forceBlend || endlessBlend(d, run) : { home: d, guest: d });
    if (d > FINAL_DEPTH) {
      const a = DEPTHS[blend.home - 1].wall.split(','), g = DEPTHS[blend.guest - 1];
      cfg.name = `The ${GUESTS[blend.guest]} ${HOMES[blend.home - 1]}`; cfg.bg = g.bg;
      cfg.wall = g.wall.split(',').map((v, i) => Math.round(v * 0.7 + a[i] * 0.3)).join(',');
    }
    const lives = (b) => blend.home === b || blend.guest === b;
    const seed = run.daily ? hashStr(run.daily + ':' + d) : (Math.random() * 1e9) | 0;
    const lv = (this.level = new Level(d, seed, Shapes.ORDER[blend.home - 1]));
    Rock.build(lv, cfg.wall, seed);
    this.backdrop = Backdrop.build(blend.home, cfg.wall, seed ^ 0x5bd1e995);
    this.backFlash = 0.6; // the new biome looms into view on arrival
    this.depthStartT = this.time || 0;
    const S = lv.S;
    const si = lv.startTile % lv.W, sj = Math.floor(lv.startTile / lv.W);
    const hp = this.player ? Math.min(run.stats.maxHp, this.player.hp + run.stats.regen) : run.stats.maxHp;
    this.player = new Player(si * S, sj * S, run.stats);
    this.player.hp = hp;
    Object.assign(this.cam, { x: this.player.x, y: this.player.y, lx: 0, ly: 0, kx: 0, ky: 0, kvx: 0, kvy: 0 }); this.punch = 0; this.huntZ = 0; this.glance = null; this.glanceW = 0;
    const ei = lv.exitTile % lv.W, ej = Math.floor(lv.exitTile / lv.W);
    this.rift = new Rift(ei * S, ej * S);
    this.rift.final = d === FINAL_DEPTH;
    this.pings = []; this.enemies = []; this.flares = []; this.fx = new Particles();
    // shards
    // endless twist (seeded for daily runs so everyone gets the same one)
    // From Endless depth 5 two twists stack, so long runs keep escalating.
    this.mut = null; this.muts = [];
    if (d > FINAL_DEPTH) {
      const rng = run.daily ? mulberry32(hashStr('mut:' + run.daily + ':' + d)) : Math.random;
      const pool = MUTATORS.slice();
      for (let n = d - FINAL_DEPTH >= 5 ? 2 : 1; n > 0; n--) this.muts.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      this.mut = this.muts.length === 1 ? this.muts[0]
        : { id: this.muts.map((m) => m.id).join('+'), name: this.muts.map((m) => m.name).join(' & '), desc: this.muts.map((m) => m.desc).join(' ') };
    }
    const has = (id) => this.has(id);
    const baseTotal = 5 + Math.floor(d * 0.7);
    const total = baseTotal + (has('shardrich') ? 4 : 0);
    this.levelShards = 0; UI.inFlight = 0; this.fullClear = false; this.finaleT = 0; this.zoomMul = 1;
    this.slowT = 0; this.slowmo = 1; this.pendingEcho = null; this.ripples = []; this.popups = []; this.skins = []; this.hitStopT = 0;
    this.required = Math.ceil(baseTotal * 0.65); // Shard Storm adds spares, not requirements
    const md = lv.maxDist;
    const sp = lv.spawnPoints(total, Math.max(10, md * 0.08), S * 11, 1, [this.rift]);
    this.shards = sp.map((p) => new Shard(p.x, p.y));
    this.required = Math.min(this.required, this.shards.length);
    // predators
    const nL = (d === 1 ? 1 : Math.min(8, 1 + Math.floor(d * 0.7))) + (has('hunters') ? 2 : 0);
    for (const p of lv.spawnPoints(nL, Math.max(28, md * (d === 1 ? 0.45 : 0.22)), S * 14, 2, this.shards)) this.enemies.push(new Lurker(p.x, p.y, d));
    if (has('quiet')) for (const e of this.enemies) e.speedMul *= 1.25;
    const nD = (3 + Math.min(d, 12)) * (has('swarm') ? 2 : 1);
    for (const p of lv.spawnPoints(nD, 14, S * 9, 1)) this.enemies.push(new Drifter(p.x, p.y));
    const nS = (d >= 4 ? (d >= 6 ? 2 : 1) + (d > FINAL_DEPTH ? 1 : 0) : 0) + (has('eclipse') ? 2 : 0);
    for (const p of lv.spawnPoints(nS, Math.max(30, md * 0.3), S * 16, 2, this.shards)) this.enemies.push(new Shade(p.x, p.y));
    if (d === 4) this.hint('shadeintro', 'Something here blots out the light. Shades hunt your GLOW — stand still to dim it.', 5);
    const nE = (d >= 3 ? Math.min(5, Math.floor((d - 1) / 2)) : 0) + (has('eels') ? 3 : 0);
    for (const p of lv.spawnPoints(nE, Math.max(30, md * 0.3), S * 18, 1)) this.enemies.push(new Eel(p.x, p.y, this));
    if (d === FINAL_DEPTH) {
      // the Warden starts far away, near the heart
      const r0 = this.rift;
      this.enemies.push(new Warden(r0.x - 300, r0.y));
      this.hint('wardenintro', 'Something vast moves through the stone here. Listen for its rumble.', 6);
    }
    this.makeFlora(d);
    this.currents = d >= 2 ? lv.buildCurrents(Math.min(5, 2 + Math.floor(d / 3)) + (has('riptide') ? 3 : 0), this.rift.x, this.rift.y) : [];
    this.currentMul = has('riptide') ? 1.6 : 1;
    if (has('glowsea')) lv.mem.fill(1); // the echo map is complete; the walls glow (see drawWalls)
    // singing crystals (from depth 2): on the rock, away from the spawn and from each other
    this.crystals = [];
    if (d >= 2) {
      const want = Math.min(6, 2 + Math.floor(d / 2));
      for (const sp of lv.floraSpots(want * 12)) {
        if (this.crystals.length >= want) break;
        if (dist(sp.x, sp.y, this.player.x, this.player.y) < 260 || dist(sp.x, sp.y, this.rift.x, this.rift.y) < 160) continue;
        if (this.crystals.some((c) => dist(c.x, c.y, sp.x, sp.y) < 420)) continue;
        const c = new Crystal(sp.x, sp.y, sp.up, sp.seed, this.crystals.length);
        if (lv.solidAt(...lv.tileOf(c.cx, c.cy))) continue; // sound couldn't reach it: it would never sing
        this.crystals.push(c);
      }
    }
    // hydrothermal vents (from depth 5): on cave floors, clear of the spawn, the Rift and each other
    this.vents = [];
    if (d >= 5) {
      const want = Math.min(5, d - 3) + (d > FINAL_DEPTH && blend.guest === 5 ? 3 : 0);
      for (const sp of lv.floraSpots(want * 16)) {
        if (this.vents.length >= want) break;
        if (sp.up !== 1) continue; // floors only: the column rises
        if (dist(sp.x, sp.y, this.player.x, this.player.y) < 320 || dist(sp.x, sp.y, this.rift.x, this.rift.y) < 220) continue;
        if (this.vents.some((v) => dist(v.x, v.y, sp.x, sp.y) < 480) || this.crystals.some((c) => dist(c.x, c.y, sp.x, sp.y) < 160)) continue;
        const fy = this.snapToFloor(sp.x, sp.y); if (fy === null) continue;
        if (lv.solidWorld(sp.x, fy - 120)) continue; // needs open water above
        this.vents.push(new Vent(sp.x, fy, sp.seed));
      }
    }
    // bone fields: the signature of the Bone Gardens (and a few in the Choir of Teeth)
    this.bones = [];
    const wantB = lives(4) ? 7 : lives(6) ? 3 : 0;
    if (wantB) for (const sp of lv.floraSpots(wantB * 14)) {
      if (this.bones.length >= wantB) break;
      if (sp.up !== 1) continue;
      if (dist(sp.x, sp.y, this.player.x, this.player.y) < 220 || dist(sp.x, sp.y, this.rift.x, this.rift.y) < 160) continue;
      if (this.bones.some((b) => dist(b.x, b.y, sp.x, sp.y) < 280)) continue;
      const fy = this.snapToFloor(sp.x, sp.y); if (fy === null) continue;
      if (lv.solidWorld(sp.x, fy - 60)) continue; // room to swim over it
      const b = new BoneField(sp.x, fy, sp.seed, lv);
      if (spanOf(b.bones) >= 60) this.bones.push(b); // a ledge too small to hold them leaves a heap: look elsewhere
    }
    // kelp beds: the Kelp Catacombs' cover
    this.kelp = [];
    if (lives(2)) for (const sp of lv.floraSpots(80)) {
      if (this.kelp.length >= 6) break;
      if (sp.up !== 1) continue;
      if (dist(sp.x, sp.y, this.rift.x, this.rift.y) < 180) continue;
      if (this.kelp.some((k) => dist(k.x, k.y, sp.x, sp.y) < 300)) continue;
      const fy = this.snapToFloor(sp.x, sp.y); if (fy === null) continue;
      if (lv.solidWorld(sp.x, fy - 110) || lv.solidWorld(sp.x - 50, fy - 60) || lv.solidWorld(sp.x + 50, fy - 60)) continue; // room to grow and swim in
      const k = new KelpBed(sp.x, fy, sp.seed, lv);
      if (spanOf(k.stalks) >= 60) this.kelp.push(k);
    }
    // murmur pockets: the Murmuring Dark answers your ping with a phantom of you
    this.murmurs = lives(3) ? lv.spawnPoints(4, 8, 520, 2, [this.rift, this.player]).map((q, i) => new MurmurPocket(q.x, q.y, (i * 0.37 + d * 0.11) % 1)) : [];
    // great bells: the Abyssal Cathedral's clock. Hung from the vault, far apart.
    this.bells = []; this.tollMask = 0;
    if (lives(7)) for (const sp of lv.floraSpots(160)) {
      if (this.bells.length >= 2) break;
      if (sp.up !== -1) continue;
      let cy = sp.y; for (let i = 0; i < 30 && !lv.solidWorld(sp.x, cy - 2); i++) cy -= 2; // settle onto the vault
      if (!lv.solidWorld(sp.x, cy - 3)) continue;
      const len = 50 + Math.floor(sp.seed * 50);
      let room = true; // the bell needs open water to swing in
      for (const [ox, oy] of [[0, len + 50], [-34, len + 20], [34, len + 20], [0, len + 110], [-40, len + 45], [40, len + 45]]) if (lv.solidWorld(sp.x + ox, cy + oy)) { room = false; break; }
      if (!room) continue;
      if (dist(sp.x, cy, this.rift.x, this.rift.y) < 250 || dist(sp.x, cy, this.player.x, this.player.y) < 300) continue;
      if (this.bells.some((b) => dist(b.x, b.y, sp.x, cy) < 900)) continue;
      this.bells.push(new Bell(sp.x, cy, len, (sp.seed * 7.31 + this.bells.length * 0.5) % 1));
    }
    // fallen lights: the Hollow Heart's remains of those who came before
    this.fallen = lives(8) ? lv.spawnPoints(3, 8, 600, 2, [this.rift, this.player]).map((q, i) => new FallenLight(q.x, q.y, (i * 0.41 + d * 0.07) % 1)) : [];
    Goals.setup(d, run);
    this.flaresLeft = run.stats.flares;
    this.state = 'play';
    this.levelTime = 0;
    this.heartT = 0;
    this.deathT = 0;
    UI.show('hud');
    Sound.setBiome(blend.home); Sound.setScore(0);
    // a one-line note on what this depth does differently (each biome has its own mechanic)
    const TIPS = { 2: ['❦', 'Kelp beds hide you, even while you swim.'], 3: ['◌', 'The dark repeats your pings. Hunters follow the copy.'], 4: ['⁂', 'Bone fields rattle if you swim along the floor.'],
      5: ['▲', 'Vents erupt in light and noise. Time your passage.'], 6: ['⁂', 'Bone fields and vents. Mind the floor.'], 7: ['♫', 'When the great bell tolls, nothing hears you. Be loud then.'], 8: ['♥', d > FINAL_DEPTH ? 'Fallen lights mend you, but hunters come to their last song.' : 'Fallen lights mend you, but their last song wakes the Warden.'] };
    UI.intro(d, cfg, this.mut, TIPS[blend.guest]);
    UI.updateHud(true);
    // initial gentle reveal so the player sees where they are
    this.pings.push(new Ping(lv, this.player.x, this.player.y, 300, { intensity: 0.8, speed: 520 }));
    Songs.enter(d);
    if (d === 1) {
      this.hint('move', 'WASD / Arrow keys to swim. Down here, you are nearly blind.', 1.2);
      this.hint('ping', 'Press SPACE (or click) to PING. Sound paints the dark.', 0);
    }
    if (d === 3) this.hint('eelintro', 'Twin green eyes in the dark? An eel. They strike at anything moving fast.', 3);
    if (d === FINAL_DEPTH) this.hint('final', 'The Hollow Heart. Gather the shards and touch the Heartstone.', 3);
  },

  updateCurrents(dt) {
    const v = this.view, p = this.player;
    for (const c of this.currents) {
      c.t += dt;
      const [bx0, by0, bx1, by1] = c.box;
      const pushEnt = (e, k) => {
        if (e.x < bx0 || e.x > bx1 || e.y < by0 || e.y > by1) return false;
        for (let i = 0; i < c.pts.length - 1; i++) {
          const [ax, ay] = c.pts[i], [nx, ny] = c.pts[i + 1];
          const d = Math.hypot(e.x - ax, e.y - ay);
          if (d < 58) {
            const l = Math.hypot(nx - ax, ny - ay) || 1, f = (1 - d / 70) * k * dt;
            e.vx += ((nx - ax) / l) * f; e.vy += ((ny - ay) / l) * f;
            return true;
          }
        }
        return false;
      };
      if (p && !p.dead && pushEnt(p, 1400 * (this.currentMul || 1))) {
        this.codexUnlock('current');
        this.hint('current', 'A current! It always flows toward the Rift — ride it, but fast movement wakes eels.');
        if (Math.random() < dt * 10) this.fx.add(p.x, p.y, rnd(-15, 15), rnd(-15, 15), 0.6, 2, '170,210,255', { ring: true, drag: 1 });
      }
      for (const e of this.enemies) if (e.type === 'drifter') pushEnt(e, 300);
      // glowing silt streaming along the current (only near the screen)
      if (v && bx1 > v.x0 && bx0 < v.x1 && by1 > v.y0 && by0 < v.y1 && Math.random() < dt * 55) {
        const i = Math.floor(Math.random() * (c.pts.length - 1));
        const [ax, ay] = c.pts[i], [nx, ny] = c.pts[i + 1];
        const l = Math.hypot(nx - ax, ny - ay) || 1;
        this.fx.add(ax + rnd(-24, 24), ay + rnd(-24, 24), ((nx - ax) / l) * 170, ((ny - ay) / l) * 170, rnd(1, 1.6), rnd(1.6, 2.6), '180,220,255', { drag: 0.1 });
      }
    }
  },

  // every sound *you* make goes through here, so the Cathedral's toll can drown it
  youHeard(loud) {
    if (this.tollMask > 0) return;
    const p = this.player;
    for (const e of this.enemies) if (e.hear) e.hear(p.x, p.y, loud, this);
  },

  updateBells(dt, glowR) {
    const p = this.player;
    this.tollMask = Math.max(0, this.tollMask - dt);
    for (const b of this.bells) {
      const ev = b.update(dt);
      if (p && glowR && dist(b.cx, b.cy, p.x, p.y) < glowR + 30) { b.lit = Math.max(b.lit, 0.55); b.mem = 1; }
      for (const pg of this.pings) if (pg.src !== b && pg.sweeps(b.cx, b.cy, 26)) { b.lit = 1; b.mem = 1; }
      const [pan, vol] = this.spatial(b.cx, b.cy, 2200);
      if (ev === 'swing' && vol > 0.04) Sound.bellSwing(pan, vol);
      if (ev === 'toll') {
        b.mem = 1;
        // the toll fills the whole cathedral: a slow, dim wave, and a moment in which nothing else is heard
        const pg = new Ping(this.level, b.cx, b.cy, 1050, { color: '255,200,140', intensity: 0.4, speed: 520, width: 1.5 });
        pg.src = b; this.pings.push(pg);
        Sound.bellToll(pan, Math.max(0.5, vol));
        this.tollMask = 2.6;
        if (p && !p.dead) {
          if (dist(p.x, p.y, b.cx, b.cy) < 600) this.shake(3);
          this.codexUnlock('bell');
          this.hint('bell', 'The great bell tolled. For a moment it drowns every sound — ping or dash now and nothing hears you.');
        }
      }
    }
  },

  // settle a floor spot onto the rock surface (floraSpots jitters x, so on slopes the spot
  // can float or sink a little); null if there's no floor close below
  snapToFloor(x, y) {
    const lv = this.level;
    let yy = y;
    for (let i = 0; i < 20 && lv.solidWorld(x, yy); i++) yy -= 2; // embedded: rise out
    for (let dy = 0; dy <= 60; dy += 2) if (lv.solidWorld(x, yy + dy)) return yy + dy - 1;
    return null;
  },

  updateVents(dt) {
    const lv = this.level, p = this.player;
    for (const v of this.vents) {
      const ev = v.update(dt);
      const [pan, vol] = this.spatial(v.x, v.y, 1300);
      if (ev === 'rumble' && vol > 0.05) Sound.ventRumble(pan, vol);
      if (ev === 'erupt') {
        v.lit = 1; v.mem = 1;
        // warm light: a slow, short ping that paints the rock around the chimney
        const pg = new Ping(lv, v.cx, v.cy, 300, { color: '255,160,100', intensity: 0.7, speed: 420, width: 1.8, sparks: this.fx, sparkCol: '255,170,110' });
        pg.src = v; this.pings.push(pg);
        if (vol > 0.03) Sound.ventErupt(pan, vol);
        for (const e of this.enemies) if (e.hear) e.hear(v.cx, v.cy, 520, this, 'vent');
        if (p && dist(p.x, p.y, v.x, v.y) < 700) {
          this.codexUnlock('vent');
          this.hint('vent', 'A vent erupted. Its light shows the way, and its roar draws hunters. Don’t get caught in the column.');
          if (dist(p.x, p.y, v.x, v.y) < 500) this.shake(4);
        }
      }
      if (v.state === 'erupt') {
        const push = (e, k) => { if (v.inColumn(e.x, e.y)) { const f = (1 - Math.abs(e.x - v.x) / 40) * k * dt; e.vy -= f; e.vx += Math.sign(e.x - v.x || 1) * f * 0.25; return true; } return false; };
        if (p && !p.dead && push(p, 2600)) { if (Math.random() < dt * 20) this.fx.add(p.x + rnd(-8, 8), p.y + 8, rnd(-20, 20), -rnd(60, 140), 0.6, 2, '255,200,150', { drag: 0.5 }); }
        for (const e of this.enemies) if (e.type === 'drifter' || e.type === 'lurker') push(e, 1200);
        const vw = this.view;
        if (vw && v.x > vw.x0 - 60 && v.x < vw.x1 + 60 && v.y > vw.y0 - 60 && v.y < vw.y1 + v.H && Math.random() < dt * 60)
          this.fx.add(v.x + rnd(-14, 14), v.y - 16, rnd(-25, 25), -rnd(150, 320), rnd(0.6, 1.3), rnd(1.5, 3), '255,210,170', { drag: 0.4 });
      } else if (v.state === 'rumble' && Math.random() < dt * 14) {
        const vw = this.view;
        if (vw && v.x > vw.x0 && v.x < vw.x1 && v.y > vw.y0 && v.y < vw.y1) this.fx.add(v.x + rnd(-8, 8), v.y - 14, rnd(-8, 8), -rnd(30, 70), 0.8, 1.6, '255,190,140', { drag: 0.6 });
      }
    }
  },

  updateBones(dt, glowR) {
    const p = this.player, st = this.run.stats;
    for (const m of this.murmurs) {
      m.cd -= dt; m.lit = Math.max(0, m.lit - dt * 0.3); m.phantom = Math.max(0, m.phantom - dt);
      if (p && glowR && dist(m.x, m.y, p.x, p.y) < glowR + 30) { m.lit = Math.max(m.lit, 0.5); m.mem = 1; }
      for (const pg of this.pings) {
        if (pg.src || !pg.sweeps(m.x, m.y, 24)) continue; // only your own pings wake it
        m.lit = 1; m.mem = 1;
        if (m.cd <= 0 && m.pending < 0) { m.pending = 0.55; m.cd = 6; }
      }
      if (m.pending >= 0) {
        m.pending -= dt;
        if (m.pending < 0) {
          m.phantom = 2.6;
          const echo = new Ping(this.level, m.x, m.y, 280, { color: '185,165,255', intensity: 0.6, speed: 600, width: 1.4 });
          echo.src = m; this.pings.push(echo);
          const [pan, v] = this.spatial(m.x, m.y, 1400);
          Sound.murmurEcho(pan, Math.max(0.2, v));
          for (const e of this.enemies) if (e.hear) e.hear(m.x, m.y, 500, this, 'phantom');
          if (p && dist(p.x, p.y, m.x, m.y) < 1300) { this.codexUnlock('murmur'); this.hint('murmur', 'Something answered your ping — a phantom of you. Hunters will chase it instead.'); }
        }
      }
    }
    for (const f of this.fallen) {
      f.update(dt);
      if (f.taken) continue;
      if (p && glowR && dist(f.x, f.y, p.x, p.y) < glowR + 20) { f.lit = Math.max(f.lit, 0.6); f.mem = 1; }
      for (const pg of this.pings) if (pg.sweeps(f.x, f.y, 14)) { f.lit = 1; f.mem = 1; if (!f.seen) { f.seen = true; this.hint('fallen', 'A fallen light. Touch it to mend your shell — but its last song will ' + (this.run.depth === FINAL_DEPTH ? 'wake the Warden.' : 'call every hunter near.')); } }
      if (p && !p.dead && dist(f.x, f.y, p.x, p.y) < 26) {
        f.taken = true; f.mem = 1;
        const heal = p.hp < st.maxHp;
        if (heal) p.hp++; else this.flaresLeft++;
        this.popup(f.x, f.y - 54, heal ? '+1 ♥' : '+1 FLARE', '255,225,170', 14, 1.4);
        this.fx.burst(f.x, f.y, 30, 140, 1.2, 2.5, '255,220,170');
        for (let i = 0; i < 18; i++) this.fx.add(f.x + rnd(-10, 10), f.y + rnd(-6, 6), rnd(-20, 20), -rnd(60, 160), rnd(0.8, 1.6), rnd(1.2, 2.4), '230,215,200', { drag: 0.6 });
        Sound.fallenSong(0, 1);
        // its last song is not yours: the toll can't hide it, and every hunter (the Warden most of all) comes
        for (const e of this.enemies) if (e.hear) e.hear(f.x, f.y, 650, this, 'fallen');
        this.codexUnlock('fallen');
        UI.updateHud(true);
      }
    }
    for (const k of this.kelp) {
      k.update(dt, p);
      if (p && glowR && Math.abs(p.x - k.x) < k.w / 2 + glowR && Math.abs(p.y - (k.y - k.h / 2)) < k.h / 2 + glowR) { k.lit = Math.max(k.lit, 0.6); k.mem = 1; }
      for (const pg of this.pings) if (pg.sweeps(k.x, k.y - k.h / 2, k.w / 2)) { k.lit = 1; k.mem = 1; }
    }
    for (const b of this.bones) {
      b.cd -= dt; b.shake = Math.max(0, b.shake - dt * 2.5);
      b.lit = Math.max(0, b.lit - dt * 0.3);
      if (p && glowR && dist(b.x, b.y - 10, p.x, p.y) < glowR + b.w / 2) { b.lit = Math.max(b.lit, 0.5); b.mem = 1; }
      for (const pg of this.pings) if (pg.sweeps(b.x, b.y - 8, b.w / 2)) { b.lit = 1; b.mem = 1; if (!b.seen) { b.seen = true; this.hint('bones', 'A bone field. It rattles if you brush through — swim above it, not along the floor.'); } }
      if (b.cd > 0) continue;
      // you: anything faster than a drift through the bones sets them off
      if (p && !p.dead && b.contains(p.x, p.y, p.r * 0.5) && p.speedNow > 70) {
        b.cd = 0.8; b.shake = 1; b.lit = 1; b.mem = 1;
        Sound.rattle(0, 1);
        this.youHeard(470 * st.noise);
        for (let i = 0; i < 10; i++) this.fx.add(b.x + rnd(-b.w / 2, b.w / 2), b.y - rnd(0, 10), rnd(-30, 30), -rnd(20, 60), 0.9, 1.8, '220,225,240', { drag: 1.5 });
        this.codexUnlock('bones');
        Input.rumble(0.25, 90);
        continue;
      }
      // a hunter crossing the bones gives itself away
      for (const e of this.enemies) {
        if ((e.type === 'lurker' || e.type === 'eel') && b.contains(e.x, e.y) && Math.hypot(e.vx || 0, e.vy || 0) > 40) {
          b.cd = 1.2; b.shake = 0.8; b.lit = Math.max(b.lit, 0.7); b.mem = 1;
          const [pan, v] = this.spatial(b.x, b.y, 1100);
          if (v > 0.04) Sound.rattle(pan, v * 0.7);
          break;
        }
      }
    }
  },

  makeFlora(d) {
    const lv = this.level;
    const kinds = d <= 2 ? ['kelp', 'kelp', 'kelp', 'coral', 'cap'] : d <= 5 ? ['kelp', 'coral', 'coral', 'cap'] : ['coral', 'cap', 'cap', 'kelp'];
    this.flora = lv.floraSpots(Math.floor(lv.W * lv.H / 55)).map((s) => new Flora(s.x, s.y, kinds[Math.floor(s.seed * 997) % kinds.length], s.up, s.seed, lv.leanAt(s.x, s.y, s.up)));
  },
  // knock a hunter back from (ox, oy) and stun it (full-charge ping, Glass Choir crystal)
  stunEnemy(e, ox, oy) {
    const d = dist(e.x, e.y, ox, oy);
    e.stun = 2.6; e.reveal = 1;
    Songs.add('stun');
    const k = 380 / (d || 1);
    e.vx = (e.x - ox) * k; e.vy = (e.y - oy) * k;
    if (e.state) { e.state = e.type === 'eel' ? 'patrol' : e.type === 'shade' ? 'drift' : 'search'; e.timer = 0; e.tx = e.x; e.ty = e.y; }
    const [pan, v] = this.spatial(e.x, e.y, 800); Sound.stun(pan, v);
    this.fx.burst(e.x, e.y, 20, 160, 0.8, 3, '200,230,255');
    this.popup(e.x, e.y - 24, 'STUNNED', '200,230,255', 11, 0.9);
    this.hitStop(0.045);
  },

  // stun every hunter near (x, y) that has a clear line to it (Seed Burst, Last Cry)
  stunAround(x, y, r, throughRock = false) {
    this.fx.add(x, y, 0, 0, 0.6, r, '255,225,170', { ring: true });
    let n = 0;
    for (const e of this.enemies) if (e.type !== 'drifter' && e.type !== 'warden' && dist(e.x, e.y, x, y) < r && (throughRock || this.level.los(x, y, e.x, e.y))) { this.stunEnemy(e, x, y); n++; }
    return n;
  },
  // a ping nothing hears: it maps the cave but makes no noise and wakes no crystal or murmur
  silentPing(x, y, R, o = {}) {
    const pg = new Ping(this.level, x, y, R, Object.assign({ intensity: 0.8, speed: 560, width: 1.5, color: '255,225,170' }, o));
    pg.src = 'silent'; pg.quiet = true; this.pings.push(pg);
  },
  // Shed Skin: a glowing husk where you dashed from. Whatever was after you goes for the husk.
  shedSkin() {
    const p = this.player;
    p.skinCd = 5; p.shed = 1.6;
    this.skins.push({ x: p.x, y: p.y, a: p.facing, t: 0 });
    for (const e of this.enemies) {
      if (e.stun > 0 || e.atk === 'lunge' || dist(e.x, e.y, p.x, p.y) > 700) continue;
      if (e.type === 'eel') { if (e.state !== 'patrol') { e.state = 'patrol'; e.timer = 0; } e.calm = 2.2; }
      else if (e.type === 'shade') { if (e.state === 'stalk' || e.state === 'windup') { e.state = 'drift'; e.timer = 0; e.wa = Math.atan2(p.y - e.y, p.x - e.x); } }
      else if (e.hear) { if (e.state === 'hunt') { e.state = 'search'; e.timer = 0; e.atk = null; } e.hear(p.x, p.y, 700, this, 'phantom'); }
    }
    Sound.murmurEcho(0, 0.35);
  },

  // A ping washing over a crystal makes it sing: it re-emits its own echo, glows,
  // and lures every hunter in earshot to *its* position (a decoy you trigger with sound).
  updateCrystals(dt, glowR) {
    const lv = this.level, p = this.player;
    for (const c of this.crystals) {
      c.cd -= dt;
      c.ring = Math.max(0, c.ring - dt * (this.run.stats.choir ? 0.065 : 0.13)); // Glass Choir: twice as long
      c.lit = Math.max(0, c.lit - dt * 0.3);
      if (p && glowR && dist(c.x, c.y, p.x, p.y) < glowR) { c.lit = Math.max(c.lit, 0.55); c.mem = 1; }
      for (const pg of this.pings) {
        if (pg.src === c || !pg.sweeps(c.cx, c.cy, 6)) continue;
        c.lit = 1; c.mem = 1;
        if (c.cd > 0 || pg.quiet) continue;
        c.ring = 1; c.cd = 5; // the cooldown also stops two crystals echoing each other forever
        const echo = new Ping(lv, c.cx, c.cy, 340, { color: '190,225,255', intensity: 0.75, speed: 560, width: 1.6, sparks: this.fx, sparkCol: '190,225,255' });
        echo.src = c; this.pings.push(echo);
        const [pan, v] = this.spatial(c.x, c.y, 1500);
        Sound.crystal(pan, Math.max(0.25, v), c.note);
        for (const e of this.enemies) if (e.hear) e.hear(c.cx, c.cy, 560, this, 'crystal');
        if (this.run.stats.choir) // Glass Choir: the crystal's song is a shockwave up close, so it's a trap you can lure hunters into
          for (const e of this.enemies) if (e.type !== 'drifter' && e.type !== 'warden' && dist(e.x, e.y, c.cx, c.cy) < 150 && lv.los(c.cx, c.cy, e.x, e.y)) this.stunEnemy(e, c.cx, c.cy);
        this.codexUnlock('crystal');
        Songs.add('ring');
        this.hint('crystal', 'A Singing Crystal rang out. Hunters will chase its song instead of you — use it as a decoy or a lantern.');
        break;
      }
    }
  },

  updateFlora(dt, glowR) {
    const p = this.player, v = this.view;
    for (const fl of this.flora) {
      if (v && (fl.x < v.x0 - 400 || fl.x > v.x1 + 400 || fl.y < v.y0 - 400 || fl.y > v.y1 + 400)) {
        // off-screen: still catch big pings, cheaply
        if (fl.lit > 0) fl.lit = Math.max(0, fl.lit - dt * 0.22);
        for (const pg of this.pings) if (pg.visible && pg.R > 600 && pg.sweeps(fl.x, fl.y - fl.up * 4)) { fl.lit = 1; fl.mem = 1; }
        continue;
      }
      fl.lit = Math.max(0, fl.lit - dt * 0.22);
      for (const pg of this.pings) if (pg.sweeps(fl.x, fl.y - fl.up * 4)) { fl.lit = 1; fl.mem = 1; }
      if (p && glowR && Math.abs(fl.x - p.x) < glowR && Math.abs(fl.y - p.y) < glowR && dist(fl.x, fl.y, p.x, p.y) < glowR) { fl.lit = Math.max(fl.lit, 0.55); fl.mem = 1; }
    }
  },

  descend() {
    const run = this.run;
    run.score += 1000 + this.run.depth * 250;
    Songs.clear();
    Sound.descend();
    this.fx.burst(this.rift.x, this.rift.y, 80, 400, 1.2, 4, '190,140,255');
    if (this.rift.final) { this.startFinale(); return; }
    // a short dive: the creature spirals into the Rift, the camera follows, the water twists
    // and the screen washes out in the Rift's light; then the mutation choice
    const p = this.player, rf = this.rift;
    this.state = 'descending'; this.descT = 0;
    this.desc = { x: rf.x, y: rf.y, a: Math.atan2(p.y - rf.y, p.x - rf.x), r: Math.max(12, dist(p.x, p.y, rf.x, rf.y)), rip: 0 };
    p.inv = 99;
    Sound.setTension(0, true); Sound.setHidden(false); Sound.duck(0.35, 1.5);
  },
  DESC_T: 1.15,
  updateDescend(dt) {
    const D = this.desc, p = this.player, k = Math.min(1, (this.descT += dt) / this.DESC_T);
    D.a += dt * (4 + k * 14); D.r *= Math.pow(0.04, dt); // tightening spiral
    p.x = D.x + Math.cos(D.a) * D.r; p.y = D.y + Math.sin(D.a) * D.r;
    p.facing = D.a + Math.PI / 2; p.vx = -Math.sin(D.a) * 200; p.vy = Math.cos(D.a) * 200;
    this.cam.x = lerp(this.cam.x, D.x, Math.min(1, dt * 6)); this.cam.y = lerp(this.cam.y, D.y, Math.min(1, dt * 6));
    // water rushes inward
    for (let i = 0; i < 3; i++) {
      const a = rnd(0, TAU), r = rnd(120, 260);
      this.fx.add(D.x + Math.cos(a) * r, D.y + Math.sin(a) * r, -Math.cos(a) * r * 2.2 + -Math.sin(a) * 160, -Math.sin(a) * r * 2.2 + Math.cos(a) * 160, rnd(0.3, 0.5), rnd(1.5, 3), this.rift.final ? '255,220,150' : '200,160,255', { drag: 0.5 });
    }
    if ((D.rip -= dt) <= 0) { D.rip = 0.22; (this.ripples || (this.ripples = [])).push({ x: D.x, y: D.y, t: 0, c: 0.6 + k * 0.4 }); }
    this.shake(2 + k * 5); Post.kick(0.3 + k * 0.5);
    this.updateAmbient(dt);
    if (k >= 1) { this.arriveT = 0.9; this.desc = null; this.offerUpgrades(); }
  },
  offerUpgrades() {
    Sound.setTension(0, true); Sound.setHidden(false);
    const cards = this.rollUpgrades();
    if (!cards.length) { this.startDepth(this.run.depth + 1); return; } // every mutation maxed
    this.state = 'upgrade';
    UI.upgrades(cards);
  },
  startFinale() {
    const rf = this.rift, p = this.player, lv = this.level;
    this.finaleT = 5.5;
    rf.open = false;
    p.inv = 99; p.vx *= 0.2; p.vy *= 0.2;
    for (const e of this.enemies) { e.stun = 99; e.reveal = 1; }
    // the whole trench sings back: cascading golden pulses across the map
    const R = Math.hypot(lv.W, lv.H) * lv.S;
    this.pings.push(new Ping(lv, rf.x, rf.y, R, { color: '255,225,150', intensity: 1, speed: 950, width: 3, rays: 900 }));
    this.finalePulses = [0.7, 1.4, 2.1];
    this.shake(20);
    Sound.victory();
    UI.toast('The Heartstone answers…', 4);
  },
  rollUpgrades(keyOnly = false) {
    const pool = UPGRADES.filter((u) => (!keyOnly || u.key) && (this.run.taken[u.id] || 0) < u.max);
    const r = this.run.rng || Math.random;
    const arr = pool.slice();
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    // at least one of the three changes how you play, while any are left
    if (!arr.slice(0, 3).some((u) => u.key)) { const k = arr.findIndex((u) => u.key); if (k > 2) [arr[2], arr[k]] = [arr[k], arr[2]]; }
    return arr.slice(0, 3);
  },
  chooseUpgrade(u) {
    this.run.taken[u.id] = (this.run.taken[u.id] || 0) + 1;
    u.apply(this.run.stats, this);
    this.startDepth(this.run.depth + 1);
  },
  win() {
    this.codexUnlock('heart');
    Songs.reach('heart', 1);
    this.state = 'win';
    Sound.setTension(0, true); Sound.setHidden(false);
    this.run.won = true;
    Sound.victory();
    this.saveBest();
    UI.endScreen('win', this.run, this.best);
  },
  continueEndless() { this.offerUpgrades(); },
  die() {
    const p = this.player;
    p.dead = true;
    Sound.death();
    this.fx.burst(p.x, p.y, 120, 300, 2, 5, this.form().core);
    this.deathT = 2.2;
  },
  saveBest() {
    const r = this.run;
    if (r.saved === r.score + ':' + r.depth) return;
    r.saved = r.score + ':' + r.depth;
    const before = FORMS.filter((f) => f.ok(this.best)).map((f) => f.id);
    const nb = { depth: Math.max(this.best.depth, r.depth), score: Math.max(this.best.score, r.score), wins: (this.best.wins || 0) + (r.won && !r.winCounted ? 1 : 0) };
    if (r.won) r.winCounted = true;
    r.unlocked = FORMS.filter((f) => f.ok(nb) && !before.includes(f.id));
    r.newBest = r.score > this.best.score;
    this.best = nb;
    Store.set('best', nb);
    if (r.daily) {
      const k = 'daily.' + r.daily, prev = Store.get(k, 0);
      r.newDaily = r.score > prev;
      if (r.newDaily) Store.set(k, r.score);
    }
    const hist = Store.get('history', []);
    hist.unshift({ depth: r.depth, score: r.score, killer: r.killer, won: !!r.won && !r.winLogged, gentle: !!r.gentle, daily: !!r.daily, t: Math.round(r.time) });
    Store.set('history', hist.slice(0, 6));
    if (r.won) r.winLogged = true;
    // tutorial hints are remembered after a player's first real dive
    if (r.depth >= 2 || r.time > 90) Store.set('hintsSeen', this.hintsShown);
  },
  pause() {
    if (this.state !== 'play' || (this.player && this.player.dead) || this.finaleT > 0) return;
    this.state = 'pause'; Sound.setTension(0, true); Sound.setHidden(false); UI.show('pause');
  },
  resume() { if (this.state !== 'pause') return; this.state = 'play'; UI.show('hud'); },
  toMenu() { this.startMenuScene(); },

  // ── Helpers ─────────────────────────────────────────────────────────
  codexUnlock(id) {
    if (!this.codex) this.codex = Store.get('codex', {});
    if (this.codex[id]) return;
    this.codex[id] = true;
    Store.set('codex', this.codex);
    const e = CODEX.find((c) => c.id === id);
    if (e && this.state === 'play') this.hintQueue.push({ text: `Codex: ${e.name} recorded`, delay: 0, codex: true, dur: 2.2 });
  },
  form() {
    const f = FORMS.find((x) => x.id === this.settings.form);
    return f && f.ok(this.best) ? f : FORMS[0];
  },
  spatial(x, y, range) {
    const ref = this.player || this.cam;
    const dx = x - ref.x, d = dist(x, y, ref.x, ref.y);
    return [clamp(dx / 500, -1, 1), clamp(1 - d / range, 0, 1)];
  },
  hint(id, text, delay = 0) {
    if (!this.settings.hints || this.hintsShown[id]) return;
    this.hintsShown[id] = true;
    this.hintQueue.push({ text, delay });
  },
  // throw the camera along (dx,dy) with speed v; the spring in update() brings it back
  kick(dx, dy, v) { if (!this.settings.shake) return; this.cam.kvx = (this.cam.kvx || 0) + dx * v; this.cam.kvy = (this.cam.kvy || 0) + dy * v; },
  shake(v) { if (this.settings.shake) this.cam.shake = Math.max(this.cam.shake, v); },
  screenToWorld(sx, sy) {
    const z = this.zoom * (this.zoomMul || 1); return [(sx - this.w / 2) / z + this.cam.x, (sy - this.h / 2) / z + this.cam.y];
  },

  firePing(charge) {
    const p = this.player, st = this.run.stats, lv = this.level;
    const R = st.pingR * (1 + charge * 1.35);
    this.pings.push(new Ping(lv, p.x, p.y, R, { intensity: 1, speed: 780 + charge * 420, width: 1.6 + charge * 1.6, sparks: charge > 0.3 ? this.fx : null, sparkCol: this.depthCfg.wall }));
    if (charge >= 0.98) Input.rumble(0.5, 180);
    Sound.ping(charge);
    if (charge > 0.3) { (this.ripples || (this.ripples = [])).push({ x: p.x, y: p.y, t: 0, c: charge }); Post.kick(charge * 0.6); }
    this.run.pings++;
    this.backFlash = Math.max(this.backFlash || 0, 0.25 + charge * 0.75);
    p.pingCd = 0.4;
    this.zoomMul = 1 - charge * 0.05;
    const loud = R * st.noise * 0.95 * (this.has('quiet') ? 0.5 : 1);
    this.youHeard(loud);
    // a full-charge ping is a shockwave that stuns predators close by
    if (charge >= 0.98) {
      this.shake(8);
      this.fx.add(p.x, p.y, 0, 0, 0.6, st.stunR, '200,240,255', { ring: true });
      for (const e of this.enemies) {
        const d = dist(e.x, e.y, p.x, p.y);
        if (d < st.stunR && e.type !== 'drifter' && e.type !== 'warden' && lv.los(p.x, p.y, e.x, e.y)) {
          this.stunEnemy(e, p.x, p.y);
          this.hint('stunned', 'Stunned! A full-charge ping is a shockwave at close range.');
        }
      }
    }
    if (st.doubleEcho) this.pendingEcho = { t: 0.35, x: p.x, y: p.y, R: R * 0.8 };
    if (this.run.pings === 1) this.hint('charge', 'HOLD Space to charge a bigger ping. Bigger reaches farther… but it is LOUDER.', 2.5);
  },

  // a brief freeze of the simulation (render keeps going): gives hits and stuns weight
  hitStop(t) { this.hitStopT = Math.max(this.hitStopT || 0, t); },
  // floating world-space text: score, status words
  popup(x, y, text, col = '200,255,245', size = 13, life = 1.1) {
    (this.popups || (this.popups = [])).push({ x, y, text, col, size, t: 0, life, vx: rnd(-8, 8) });
    if (this.popups.length > 24) this.popups.shift();
  },

  closeCall(src) {
    this.slowT = 0.5; this.punch = 1;
    Songs.add('close');
    this.run.score += 50;
    this.fx.add(this.player.x, this.player.y, 0, 0, 0.6, 50, '255,255,255', { ring: true });
    this.popup(this.player.x, this.player.y - 26, 'CLOSE CALL  +50', '255,255,255', 13, 1.3);
    Post.kick(0.5);
    Sound.stun(0, 0.5);
  },

  openRift() {
    const p = this.player;
    this.rift.open = true; this.rift.known = true; this.rift.beaconT = 0.3;
    // the opening is an event: the world shudders and the water bends around you
    this.slowT = Math.max(this.slowT, 0.45); this.shake(7); Post.kick(0.9); Sound.riftOpen(this.rift.final);
    (this.ripples || (this.ripples = [])).push({ x: p.x, y: p.y, t: 0, c: 1 });
    this.backFlash = 1;
    this.glance = { x: this.rift.x, y: this.rift.y, t: 0, dur: 2.4 }; // the camera looks toward where it opened
    UI.toast(this.rift.final ? 'The Heartstone awakens. Follow its song.' : 'THE RIFT IS OPEN. Follow its deep call.', 3);
  },

  damage(src) {
    const p = this.player;
    if (p.inv > 0 || p.dead) return;
    p.hp -= 1; Goals.drop('hurt');
    p.inv = 1.4;
    this.run.hits++;
    const a = Math.atan2(p.y - src.y, p.x - src.x);
    p.vx = Math.cos(a) * 420; p.vy = Math.sin(a) * 420;
    this.shake(10); this.kick(Math.cos(a), Math.sin(a), 780);
    this.flash = 1; Post.kick(1); this.hitStop(0.09); Sound.duck(0.3, 1.4);
    Input.rumble(0.9, 260);
    Sound.hurt();
    this.fx.burst(p.x, p.y, 30, 260, 0.7, 3, '255,120,120');
    if (src.type === 'lurker') { src.state = 'retreat'; src.timer = 0; src.atk = null; src.nearMiss = false; }
    if (src.type === 'eel') { src.state = 'patrol'; src.timer = 0; src.stun = 1; }
    if (src.type === 'shade') { src.state = 'recover'; src.timer = 0; }
    if (src.type === 'warden') { src.state = 'roam'; src.timer = 0; src.tx = src.x + Math.cos(src.facing) * 900; src.ty = src.y + Math.sin(src.facing) * 900; p.inv = 2.2; }
    if (p.hp > 0 && this.run.stats.cry && this.stunAround(p.x, p.y, 260)) { this.shake(12); Sound.stun(0, 1); }
    UI.updateHud(true);
    if (p.hp <= 0) { this.run.killer = src.type; this.die(); }
    else if (p.hp === 1) this.hint('lowhp', 'Your shell is cracking. Some mutations can mend it.');
  },

  // ── Main loop ───────────────────────────────────────────────────────
  frame(dt) {
    this.time += dt;
    if (this.ripples) { for (const r of this.ripples) r.t += dt; this.ripples = this.ripples.filter((r) => r.t < 0.35); }
    if (this.arriveT > 0 && this.state === 'play') this.arriveT = Math.max(0, this.arriveT - dt);
    if (this.popups && this.popups.length && this.state !== 'pause') { for (const q of this.popups) { q.t += dt; q.x += q.vx * dt; } this.popups = this.popups.filter((q) => q.t < q.life); }
    Input.poll();
    if (this.state !== 'play') UI.padNav();
    // hint queue
    if (this.hintQueue.length && !UI.toastBusy() && (this.state === 'play' || this.state === 'menu')) {
      const h = this.hintQueue[0];
      h.delay -= dt;
      if (h.delay <= 0) { this.hintQueue.shift(); if (h.song) { Sound.songDone(); UI.songToast(h.text, h.dur); } else if (h.codex) UI.codexToast(h.text, h.dur); else UI.toast(h.text); }
    }
    if (this.state === 'play') {
      if (Input.hit('KeyM', 'Tab')) { this.settings.map = !this.settings.map; Store.set('settings', this.settings); }
      if (Input.hit('Escape', 'KeyP')) this.pause();
      else if (this.hitStopT > 0) this.hitStopT -= dt;
      else this.update(dt * this.slowmo);
    } else if (this.state === 'pause') {
      if (Input.hit('Escape', 'KeyP')) this.resume();
    } else if (this.state === 'menu') {
      this.updateMenu(dt);
    } else if (this.state === 'descending') {
      this.updateDescend(dt);
    } else if (this.state === 'upgrade') {
      for (let i = 0; i < 3; i++) if (Input.hit('Digit' + (i + 1))) UI.pickCard(i);
      this.updateAmbient(dt);
    } else {
      this.updateAmbient(dt);
    }
    this.render();
    Post.render(this, dt);
    Input.endFrame();
  },

  updateMenu(dt) {
    const m = this.menuCam, lv = this.level;
    m.t += dt;
    // camera drifts along a lissajous path through open space
    const tx = m.x + Math.cos(m.t * 0.07) * 600, ty = m.y + Math.sin(m.t * 0.11) * 280;
    this.cam.x = lerp(this.cam.x, tx, dt * 0.5); this.cam.y = lerp(this.cam.y, ty, dt * 0.5);
    m.pingT -= dt;
    if (m.pingT <= 0) {
      m.pingT = 2.6;
      // ping from nearest open spot to camera
      let [i, j] = lv.tileOf(this.cam.x, this.cam.y);
      for (let r = 0; r < 12 && lv.solidAt(i, j); r++) { i += rndi(-1, 1); j += rndi(-1, 1); }
      if (!lv.solidAt(i, j)) this.pings.push(new Ping(lv, i * lv.S, j * lv.S, 900, { intensity: 0.9, speed: 520, width: 2 }));
    }
    this.updateAmbient(dt);
  },

  updateAmbient(dt) {
    const lv = this.level;
    if (!lv) return;
    lv.decay(dt, 0.3);
    for (const pg of this.pings) pg.update(dt, lv);
    this.pings = this.pings.filter((p) => !p.done);
    for (const e of this.enemies) {
      if (e.type === 'drifter') e.update(dt, this);
      else e.t += dt;
      for (const pg of this.pings) if (pg.sweeps(e.x, e.y, e.r)) e.reveal = 1;
      e.reveal = Math.max(0, e.reveal - dt * 0.35);
    }
    for (const s of this.shards) {
      s.t += dt;
      for (const pg of this.pings) if (pg.sweeps(s.x, s.y)) s.reveal = 1;
      s.reveal = Math.max(0, s.reveal - dt * 0.3);
    }
    this.updateFlora(dt, 0);
    this.fx.update(dt);
    this.updatePlankton(dt);
  },

  update(dt) {
    const run = this.run, st = run.stats, p = this.player, lv = this.level;
    run.time += dt; this.levelTime += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.8);

    // ── death sequence
    if (p.dead) {
      this.deathT -= dt;
      this.slowmo = lerp(this.slowmo, 0.35, dt * 2);
      if (this.deathT <= 0) {
        this.slowmo = 1;
        this.state = 'dead';
        this.saveBest();
        UI.endScreen('dead', run, this.best);
      }
    } else if (this.slowT > 0) { this.slowT -= dt / Math.max(0.2, this.slowmo); this.slowmo = lerp(this.slowmo, 0.3, dt * 12); }
    else this.slowmo = lerp(this.slowmo, 1, dt * 3);

    // ── finale
    if (this.finaleT > 0) {
      this.finaleT -= dt;
      const el = 5.5 - this.finaleT;
      while (this.finalePulses.length && el >= this.finalePulses[0]) {
        this.finalePulses.shift();
        const lv0 = this.level, R = Math.hypot(lv0.W, lv0.H) * lv0.S;
        this.pings.push(new Ping(lv0, this.rift.x, this.rift.y, R, { color: '255,240,200', intensity: 0.7, speed: 1100, width: 2, rays: 720, revealEnts: false }));
        Sound.beacon(0, 0.8);
      }
      // the song ignores rock: reveal every wall within the expanding radius
      const lvF = this.level, front = el * 900, W = lvF.W, S = lvF.S, rx = this.rift.x, ry = this.rift.y;
      for (let k = 0; k < lvF.cellSegs.length; k++) {
        if (!lvF.cellSegs[k]) continue;
        const cx = (k % W) * S, cy = ((k / W) | 0) * S;
        const d = Math.hypot(cx - rx, cy - ry);
        if (d < front) {
          const v = d > front - 200 ? 1 : 0.75;
          for (const kk of [k, k + 1, k + W, k + W + 1]) if (lvF.reveal[kk] < v) { lvF.reveal[kk] = v; lvF.mem[kk] = 1; }
        }
      }
      for (const fl of this.flora) if (Math.hypot(fl.x - rx, fl.y - ry) < front) { fl.lit = 1; fl.mem = 1; }
      if (Math.random() < dt * 30) this.fx.add(this.rift.x + rnd(-40, 40), this.rift.y + rnd(-40, 40), rnd(-80, 80), rnd(-120, -20), 2, 4, '255,230,160');
      p.vx *= 0.9; p.vy *= 0.9;
      if (this.finaleT <= 0) { this.finaleT = 0; this.win(); return; }
    }

    // ── player control
    if (!p.dead && !(this.finaleT > 0)) {
      let ix = 0, iy = 0;
      if (Input.down('KeyA', 'ArrowLeft')) ix -= 1;
      if (Input.down('KeyD', 'ArrowRight')) ix += 1;
      if (Input.down('KeyW', 'ArrowUp')) iy -= 1;
      if (Input.down('KeyS', 'ArrowDown')) iy += 1;
      const il = Math.hypot(ix, iy);
      if (il > 0) { ix /= il; iy /= il; }
      else if (Input.touch.ax || Input.touch.ay) { ix = Input.touch.ax; iy = Input.touch.ay; }
      else if (Input.pad.ax || Input.pad.ay) { ix = Input.pad.ax; iy = Input.pad.ay; const pl = Math.hypot(ix, iy); if (pl > 1) { ix /= pl; iy /= pl; } }
      const accel = 950 * st.speed * (this.star && this.star.held ? 0.85 : 1); // the star is heavy
      p.vx += ix * accel * dt; p.vy += iy * accel * dt;
      const drag = p.dashT > 0 ? 1.2 : 4.1;
      const f = Math.exp(-drag * dt);
      p.vx *= f; p.vy *= f;
      p.dashT = Math.max(0, p.dashT - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.pingCd = Math.max(0, p.pingCd - dt);
      p.inv = Math.max(0, p.inv - dt);
      p.skinCd = Math.max(0, (p.skinCd || 0) - dt); p.shed = Math.max(0, (p.shed || 0) - dt);
      // dash
      if (Input.hit('ShiftLeft', 'ShiftRight') && p.dashCd <= 0) {
        let dx = ix, dy = iy;
        if (!il) { dx = Math.cos(p.facing); dy = Math.sin(p.facing); }
        p.vx = dx * 580 * Math.sqrt(st.speed); p.vy = dy * 580 * Math.sqrt(st.speed);
        p.dashT = 0.22; p.inv = Math.max(p.inv, 0.25); p.dashCd = st.dashCd;
        Sound.dash();
        this.fx.burst(p.x, p.y, 16, 120, 0.5, 2.5, this.form().core);
        this.youHeard(190 * st.noise);
        if (st.skin && !(p.skinCd > 0)) this.shedSkin();
      }
      // ping (tap = quick, hold = charge)
      const held = Input.down('Space') || Input.mouse.down;
      if ((Input.hit('Space') || Input.hit('Mouse0')) && p.pingCd <= 0) { p.charging = true; p.chargeT = 0; p.lastChargeTick = 0; }
      if (p.charging) {
        p.chargeT += dt;
        const c = clamp((p.chargeT - 0.12) / 0.85, 0, 1);
        const tick = Math.floor(c * 5);
        if (tick > p.lastChargeTick) { p.lastChargeTick = tick; Sound.charge(c); }
        if (!held) { p.charging = false; Sound.chargeHum(-1); this.firePing(c); }
        else if (p.chargeT > 0.12) Sound.chargeHum(c);
      }
      // flare
      if (Input.hit('KeyF', 'KeyE', 'Mouse2')) {
        if (this.flaresLeft > 0) {
          let ax = Math.cos(p.facing), ay = Math.sin(p.facing);
          if (Input.mouse.used) {
            const [wx, wy] = this.screenToWorld(Input.mouse.x, Input.mouse.y);
            const l = dist(wx, wy, p.x, p.y) || 1; ax = (wx - p.x) / l; ay = (wy - p.y) / l;
          }
          this.flares.push(new Flare(p.x, p.y, ax * 460 + p.vx * 0.5, ay * 460 + p.vy * 0.5));
          this.flaresLeft--; run.threw = true;
          Sound.flare();
          UI.updateHud(true);
        } else UI.toast('No flares left.', 1.2);
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      lv.collide(p, p.r, 0.25);
      p.speedNow = Math.hypot(p.vx, p.vy);
      // stillness dims your glow: hidden from light-hunters, harder for Lurkers to feel
      p.noInputT = !il && !(Input.pad.ax || Input.pad.ay) && !(Input.touch.ax || Input.touch.ay) ? (p.noInputT || 0) + dt : 0;
      p.still = p.speedNow < 30 && !il && !(Input.pad.ax || Input.pad.ay) && !(Input.touch.ax || Input.touch.ay) && !p.charging ? (p.still || 0) + dt : 0; // must actually stop, not push into a wall
      const wasHidden = p.hidden;
      const wasKelp = p.inKelp;
      p.inKelp = this.kelp.length > 0 && this.kelp.some((k) => k.contains(p.x, p.y));
      if (p.inKelp && !wasKelp) { Sound.rustle(0, 0.35); this.codexUnlock('kelp'); this.hint('kelp', 'Inside the kelp you stay hidden even while you swim. A dash tears through it loudly.'); }
      if (p.inKelp && p.dashT > 0.15) { const kb = this.kelp.find((k) => k.contains(p.x, p.y)); if (kb && kb.cd <= 0) { kb.cd = 0.6; Sound.rustle(0, 1); this.youHeard(360 * st.noise); } }
      // not while the arrival card plays: you'd be "HIDDEN" (ring, label, hush) before touching a key
      p.hidden = (p.still > 0.5 || (p.inKelp && p.dashT <= 0 && !p.charging)) && this.time - (this.depthStartT || 0) > 3 && !this.has('glowsea') && !(this.star && this.star.held); // Lantern Sea: you glow too
      if (p.hidden && !wasHidden) { Sound.hush(); if (this.run.depth >= 4) this.hint('hidden', 'Hidden. Your glow is dimmed — Shades cannot see you and Lurkers must come closer to sense you.'); }
      if (p.hidden) Songs.add('hidden', dt);
      p.dim = lerp(p.dim ?? 1, p.hidden ? 0.35 : 1, Math.min(1, dt * 4));
      Sound.setHidden(!!p.hidden && !p.dead);
      if (st.listen && p.hidden) { if ((p.listenT = (p.listenT ?? 0.6) - dt) <= 0) { p.listenT = 1.8; this.silentPing(p.x, p.y, st.pingR * 0.8, { color: '190,170,255', speed: 420 }); } } else p.listenT = 0.6;
      if (p.speedNow > 20) p.facing += angDiff(p.facing, Math.atan2(p.vy, p.vx)) * Math.min(1, dt * 10);
      p.t += dt;
      // trail
      // tail: rope chain that streams behind and relaxes toward -facing when idle
      const tr = p.trail;
      tr[0].x = p.x - Math.cos(p.facing) * 6; tr[0].y = p.y - Math.sin(p.facing) * 6;
      const bx = -Math.cos(p.facing), by = -Math.sin(p.facing);
      for (let i = 1; i < tr.length; i++) {
        const a = tr[i - 1], b = tr[i];
        const wig = Math.sin(p.t * 7 - i * 0.7) * (0.6 + i * 0.12);
        b.x += (a.x + bx * 4 - by * wig - b.x) * Math.min(1, dt * 6);
        b.y += (a.y + by * 4 + bx * wig - b.y) * Math.min(1, dt * 6);
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        if (d > 4) { b.x = a.x + (dx / d) * 4; b.y = a.y + (dy / d) * 4; }
      }
      // bubbles
      if (p.speedNow > 120 && Math.random() < dt * 8) this.fx.add(p.x - Math.cos(p.facing) * 10, p.y - Math.sin(p.facing) * 10, rnd(-10, 10), rnd(-30, -10), 1.2, rnd(1.5, 3), '150,220,255', { ring: true, drag: 1 });
      // self glow: soft continuous reveal around the player
      p.glowTimer -= dt;
      if (p.glowTimer <= 0) {
        p.glowTimer = 0.12;
        const gp = new Ping(lv, p.x, p.y, st.glowR * (0.55 + 0.45 * (p.dim ?? 1)), { rays: 80, speed: 1e6, intensity: 0.42, visible: false });
        gp.update(0.01, lv);
      }
    }
    // twin echo
    if (this.pendingEcho) {
      this.pendingEcho.t -= dt;
      if (this.pendingEcho.t <= 0) {
        const e = this.pendingEcho; this.pendingEcho = null;
        this.pings.push(new Ping(lv, e.x, e.y, e.R, { intensity: 0.7, speed: 700, color: '180,200,255' }));
        Sound.ping(0.2, 0, 0.35);
      }
    }

    // ── world
    lv.decay(dt, this.finaleT > 0 ? 0.03 : st.decay);
    for (const pg of this.pings) pg.update(dt, lv);
    this.pings = this.pings.filter((x) => !x.done);
    this.updateCrystals(dt, p.dead ? 0 : st.glowR);

    // flares
    for (const f of this.flares) {
      f.t += dt; f.life -= dt;
      const fr = Math.exp(-2.2 * dt);
      f.vx *= fr; f.vy *= fr;
      f.x += f.vx * dt; f.y += f.vy * dt;
      lv.collide(f, 5, 0.5);
      f.pingT -= dt;
      if (f.pingT <= 0 && f.life > 0) {
        f.pingT = 0.25;
        const gp = new Ping(lv, f.x, f.y, 280, { rays: 120, speed: 1e6, intensity: 0.75, visible: false });
        gp.update(0.01, lv);
        for (const e of [...this.enemies, ...this.shards]) {
          const d = dist(e.x, e.y, f.x, f.y);
          if (d < 280 && lv.los(f.x, f.y, e.x, e.y)) e.reveal = Math.max(e.reveal, 0.9);
        }
      }
      f.callT -= dt;
      if (f.callT <= 0 && f.life > 1) {
        f.callT = 1.0;
        for (const e of this.enemies) if (e.hear && e.state !== 'hunt') e.hear(f.x, f.y, 800, this, 'flare');
      }
      if (Math.random() < dt * 20) this.fx.add(f.x, f.y, rnd(-20, 20), rnd(-40, -5), 0.8, 2, '255,240,170');
      if (f.life <= 0 && st.seed) { // Seed Burst
        this.fx.burst(f.x, f.y, 50, 320, 0.9, 3.5, '255,220,150'); this.stunAround(f.x, f.y, 190);
        this.silentPing(f.x, f.y, 260, { speed: 900 });
        const [pan, v] = this.spatial(f.x, f.y, 1200); Sound.stun(pan, 0.3 + v * 0.7); if (v > 0.6) this.shake(5);
      }
      if (f.life <= 0) this.fx.burst(f.x, f.y, 14, 80, 0.8, 2, '255,220,150');
    }
    this.flares = this.flares.filter((f) => f.life > 0);

    // enemies
    let tension = 0, nearestThreat = 1e9;
    for (const e of this.enemies) {
      e.update(dt, this);
      for (const pg of this.pings) if (pg.revealEnts && pg.sweeps(e.x, e.y, e.r)) e.reveal = 1;
      const d = dist(e.x, e.y, p.x, p.y);
      if (!p.dead && d < st.glowR + e.r && lv.los(p.x, p.y, e.x, e.y)) e.reveal = Math.max(e.reveal, 0.75 * (1 - d / (st.glowR + e.r)) + 0.25);
      if (st.sense && e.type !== 'drifter' && d < 380) e.reveal = Math.max(e.reveal, 0.22 * (1 - d / 380) + 0.05);
      if (e.reveal > 0.6) this.codexUnlock(e.type);
      e.reveal = Math.max(0, e.reveal - dt * st.decay * 1.15);
      if (e.type === 'lurker') {
        if (e.state === 'hunt') { tension = 1; nearestThreat = Math.min(nearestThreat, d); }
        else if (e.state === 'investigate') tension = Math.max(tension, 0.5);
        if (d < 520 && e.state === 'idle') this.hint('lure', 'Not every light down here is a friend…');
      }
      if (e.type === 'warden') { tension = Math.max(tension, e.state === 'hunt' ? 1 : 0.5); if (e.state === 'hunt') nearestThreat = Math.min(nearestThreat, d); }
      if (e.type === 'eel' && (e.state === 'strike' || e.state === 'coil')) { tension = Math.max(tension, 0.8); nearestThreat = Math.min(nearestThreat, d); }
      // Needle Rush: a dash through a hunter stuns it and hands the dash back
      if (st.needle && p.dashT > 0 && !p.dead && e.stun <= 0 && e.type !== 'drifter' && e.type !== 'warden'
        && (d < e.r + p.r + 8 || (e.type === 'eel' && e.body.some((b) => dist(b.x, b.y, p.x, p.y) < 10 + p.r)))) {
        this.stunEnemy(e, p.x - p.vx * 0.1, p.y - p.vy * 0.1);
        p.dashCd = Math.min(p.dashCd, 0.25); p.inv = Math.max(p.inv, 0.35);
        run.score += 50; this.popup(p.x, p.y - 44, 'PIERCED  +50', '255,225,170', 13, 1.1); this.kick(Math.cos(p.facing), Math.sin(p.facing), 300); Post.kick(0.5); Input.rumble(0.4, 90);
      }
      // contact damage
      if (!p.dead && e.stun <= 0) {
        if (e.type === 'warden') { if (e.hits(p.x, p.y, p.r)) this.damage(e); }
        else if (e.type === 'shade') { if (d < e.r + p.r && e.state === 'swoop') this.damage(e); }
        else if (e.type === 'eel') {
          for (let i = 0; i < 4; i++) { const b = e.body[i]; if (dist(b.x, b.y, p.x, p.y) < 10 + p.r) { this.damage(e); break; } }
        } else if (d < e.r + p.r - (e.type === 'drifter' ? 3 : -2)) this.damage(e);
      }
    }
    Sound.setTension(p.dead ? 0 : tension); Sound.setScore(p.dead ? -1 : Goals.progress(), !!this.rift.open || this.finaleT > 0);
    // camera breathes out a little while something hunts you close by (the music already says so)
    this.huntZ = lerp(this.huntZ || 0, !p.dead && tension >= 0.8 && nearestThreat < 650 ? 1 : 0, Math.min(1, dt * 1.6));
    // heartbeat when something hunts you nearby
    if (nearestThreat < 600 && !p.dead) {
      this.heartT -= dt;
      if (this.heartT <= 0) { this.heartT = 0.45 + (nearestThreat / 600) * 0.6; Sound.heartbeat(0.9 - nearestThreat / 1000); }
    }

    // shards
    for (const s of this.shards) {
      if (s.taken) continue;
      s.t += dt;
      for (const pg of this.pings) if (pg.revealEnts && pg.sweeps(s.x, s.y)) s.reveal = 1;
      const d = dist(s.x, s.y, p.x, p.y);
      if (d < st.glowR && lv.los(p.x, p.y, s.x, s.y)) s.reveal = Math.max(s.reveal, 0.9);
      // anti-frustration: shards still undiscovered after a while call out on their own
      if (!s.known && this.levelTime > 70 && !p.dead) {
        s.pulseT = (s.pulseT ?? rnd(0, 4)) - dt;
        if (s.pulseT <= 0) {
          this.pings.push(new Ping(lv, s.x, s.y, 260, { color: '150,255,240', intensity: 0.7, speed: 360, revealEnts: false, width: 2 }));
          s.reveal = 1;
          const [pan, v] = this.spatial(s.x, s.y, 2500);
          Sound.shardCall(pan, 0.4 + v);
          this.hint('shardcall', 'The shards you missed are calling out. Follow the arrows ◆.');
        }
      }
      if (s.reveal > 0.5 && !s.known) { s.known = true; this.codexUnlock('shard'); this.hint('shard', 'That glimmer is an Echo Shard ◆. Collect enough to open the Rift — find them ALL to mend your shell.'); }
      s.reveal = Math.max(0, s.reveal - dt * st.decay * 0.8);
      // shards softly sing so you can find them by ear
      s.callT -= dt;
      if (s.callT <= 0) {
        s.callT = rnd(3, 6);
        const range = 520 + st.magnet * 3;
        if (d < range) {
          const [pan] = this.spatial(s.x, s.y, range);
          Sound.shardCall(pan, (1 - d / range) * (0.5 + st.magnet / 140));
          this.fx.add(s.x, s.y, 0, 0, 0.9, 8, '170,255,240');
        }
      }
      if (st.magnet > 0 && d < st.magnet + 30 && !p.dead) { s.x += ((p.x - s.x) / d) * 160 * dt; s.y += ((p.y - s.y) / d) * 160 * dt; }
      if (d < 22 && !p.dead) {
        s.taken = true;
        this.levelShards++; run.shards++; Songs.add('shards');
        run.score += 100;
        Sound.collect(this.levelShards);
        if (st.chorus) { this.silentPing(p.x, p.y, st.pingR * 1.4, { color: '150,255,240', speed: 700 }); p.dashCd = 0; }
        this.fx.burst(s.x, s.y, 36, 220, 0.9, 3, '150,255,240');
        this.fx.add(s.x, s.y, 0, 0, 0.5, 40, '150,255,240', { ring: true });
        this.popup(s.x, s.y - 18, '+100', '150,255,240', 12, 0.9);
        { const z = this.zoom * (this.zoomMul || 1); UI.flyShard((s.x - this.cam.x) * z + this.w / 2, (s.y - this.cam.y) * z + this.h / 2); }
        if (!Goals.special() && this.levelShards === this.required) {
          this.openRift();
          this.hint('flare', 'Tip: F / Right-click throws a flare — light, and a lure for hunters.', 6);
        } else if (this.levelShards === 1 && this.run.depth === 1) {
          this.hint('flare', 'F / Right-click throws a flare — it lights the area and lures hunters away.', 1);
          this.hint('dash', 'SHIFT to dash. It is quick… but makes a little noise.', 9);
        }
        if (!this.fullClear && this.shards.every((o) => o.taken)) {
          this.fullClear = true; Songs.add('full');
          run.score += 500;
          const healed = p.hp < st.maxHp;
          if (healed) { p.hp++; this.fx.burst(p.x, p.y, 40, 200, 1, 3, '130,235,255'); }
          UI.toast(healed ? 'Every shard found! +500 · Shell mended ♥' : 'Every shard found! +500', 2.5);
          this.popup(p.x, p.y - 34, '+500', '255,230,160', 16, 1.4);
          UI.updateHud(true);
        }
      }
    }
    this.shards = this.shards.filter((s) => !s.taken);

    // rift
    const rf = this.rift;
    rf.t += dt;
    for (const pg of this.pings) if (pg.revealEnts && pg.sweeps(rf.x, rf.y, 20)) { rf.reveal = 1; rf.known = true; if (!rf.final) this.codexUnlock('rift'); }
    rf.reveal = Math.max(0, rf.reveal - dt * 0.3);
    if (rf.open) {
      rf.beaconT -= dt;
      if (rf.beaconT <= 0) {
        rf.beaconT = 2.6;
        this.pings.push(new Ping(lv, rf.x, rf.y, 420, { color: rf.final ? '255,220,140' : '190,140,255', intensity: 0.75, speed: 480, revealEnts: false, width: 2.5 }));
        const [pan, v] = this.spatial(rf.x, rf.y, 3000);
        Sound.beacon(pan, 0.25 + v * 0.75);
      }
      if (!p.dead && dist(p.x, p.y, rf.x, rf.y) < 34) this.descend();
      // gentle pull
      const d = dist(p.x, p.y, rf.x, rf.y);
      if (d < 140 && !p.dead) { p.vx += ((rf.x - p.x) / d) * 300 * dt; p.vy += ((rf.y - p.y) / d) * 300 * dt; }
    } else if (!p.dead && dist(p.x, p.y, rf.x, rf.y) < 60) {
      this.hint('locked', Goals.sealed());
    }

    Goals.update(dt);
    this.updateCurrents(dt);
    this.updateVents(dt);
    this.updateBells(dt, p.dead ? 0 : st.glowR);
    this.updateBones(dt, p.dead ? 0 : st.glowR);
    this.updateFlora(dt, p.dead ? 0 : st.glowR);
    for (const k of this.skins) k.t += dt;
    this.skins = this.skins.filter((k) => k.t < 2.4);
    this.fx.update(dt);
    this.updatePlankton(dt);

    // camera
    // look-ahead is smoothed on its own, slower spring: dashes and bumps no longer jerk the view,
    // while steady swimming still opens up space in front of you
    const c = this.cam, lead = 0.36;
    c.lx = lerp(c.lx || 0, p.dead ? 0 : clamp(p.vx * lead, -150, 150), Math.min(1, dt * 2.2));
    c.ly = lerp(c.ly || 0, p.dead ? 0 : clamp(p.vy * lead, -110, 110), Math.min(1, dt * 2.2));
    let tx = p.x + c.lx, ty = p.y + c.ly;
    // glance: when the Rift opens the view leans toward it (never so far you leave the frame),
    // holds a beat, then hands back. You keep full control throughout.
    const gl = this.glance; this.glanceW = 0;
    if (gl) {
      gl.t += dt; const k = gl.t / gl.dur;
      if (k >= 1 || p.dead) this.glance = null;
      else {
        const w = k < 0.22 ? easeInOut(k / 0.22) : k < 0.6 ? 1 : 1 - easeInOut((k - 0.6) / 0.4);
        const reach = Math.min(this.w, this.h) / this.zoom * 0.36;
        let dx = gl.x - p.x, dy = gl.y - p.y; const l = Math.hypot(dx, dy) || 1;
        if (l > reach) { dx *= reach / l; dy *= reach / l; }
        tx = lerp(tx, p.x + dx, w); ty = lerp(ty, p.y + dy, w); this.glanceW = w;
      }
    }
    c.x = lerp(c.x, tx, Math.min(1, dt * (gl ? 3 : 5)));
    c.y = lerp(c.y, ty, Math.min(1, dt * (gl ? 3 : 5)));
    // directional kick: a damped spring that throws the view away from a hit, then settles
    c.kvx = (c.kvx || 0) - ((c.kx || 0) * 220 + (c.kvx || 0) * 22) * dt; c.kvy = (c.kvy || 0) - ((c.ky || 0) * 220 + (c.kvy || 0) * 22) * dt;
    c.kx = (c.kx || 0) + c.kvx * dt; c.ky = (c.ky || 0) + c.kvy * dt;
    c.shake = Math.max(0, c.shake - dt * 30);
    this.punch = Math.max(0, (this.punch || 0) - dt * 2.2);
    UI.updateHud();
  },

  updatePlankton(dt) {
    this.backFlash = Math.max(0, (this.backFlash || 0) - dt * 0.7);
    const vw = this.w / this.zoom, vh = this.h / this.zoom;
    for (const k of this.plankton) {
      k.t += dt;
      k.x += Math.sin(k.t * 0.5 + k.z * 9) * 6 * dt;
      k.y -= 4 * dt * k.z;
      // wrap relative to camera (parallax)
      const px = k.x - this.cam.x * k.z, py = k.y - this.cam.y * k.z;
      if (px < -vw * 0.6) k.x += vw * 1.2; else if (px > vw * 0.6) k.x -= vw * 1.2;
      if (py < -vh * 0.6) k.y += vh * 1.2; else if (py > vh * 0.6) k.y -= vh * 1.2;
      k.lit = Math.max(0, k.lit - dt * 1.2);
    }
  },

  // ── Rendering ───────────────────────────────────────────────────────
  render() {
    const ctx = this.ctx, lv = this.level;
    const p0 = this.player;
    const cz = p0 && p0.charging ? clamp((p0.chargeT - 0.12) / 0.85, 0, 1) : 0;
    const dk = this.state === 'descending' ? Math.min(1, this.descT / this.DESC_T) : 0;
    this.zoomMul = lerp(this.zoomMul || 1, this.finaleT > 0 ? 0.5 : dk ? 1 + dk * dk * 1.6 : 1 + cz * 0.06 + (this.punch || 0) * 0.07 - (this.huntZ || 0) * 0.07 - (this.glanceW || 0) * 0.08, this.finaleT > 0 ? 0.03 : dk ? 0.2 : 0.12);
    const dpr = this.dpr, z = this.zoom * this.zoomMul;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cfg = this.depthCfg;
    const bg = ctx.createRadialGradient(this.w / 2, this.h / 2, 0, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
    bg.addColorStop(0, cfg.bg[0]); bg.addColorStop(1, cfg.bg[1]);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, this.w, this.h);
    if (!lv) return;

    const sx = this.cam.shake ? rnd(-1, 1) * this.cam.shake : 0, sy = this.cam.shake ? rnd(-1, 1) * this.cam.shake : 0;
    const cx = this.cam.x + (sx + (this.cam.kx || 0)) / z, cy = this.cam.y + (sy + (this.cam.ky || 0)) / z;
    const view = { x0: cx - this.w / 2 / z - 60, x1: cx + this.w / 2 / z + 60, y0: cy - this.h / 2 / z - 60, y1: cy + this.h / 2 / z + 60 };
    this.view = view;

    // distant biome silhouettes (parallax); a ping makes them loom out of the dark
    Backdrop.draw(ctx, this.backdrop, cx * z, cy * z, this.w, this.h, this.backFlash || 0, this.time);

    // plankton (parallax, screen-ish space)
    ctx.globalCompositeOperation = 'lighter';
    for (const k of this.plankton) {
      const px = (k.x - this.cam.x * k.z) * z + this.w / 2, py = (k.y - this.cam.y * k.z) * z + this.h / 2;
      // light up when a wavefront passes their world position
      const wx = this.cam.x + (px - this.w / 2) / z, wy = this.cam.y + (py - this.h / 2) / z;
      for (const pg of this.pings) if (pg.visible && Math.abs(dist(wx, wy, pg.x, pg.y) - pg.front) < 26 && pg.front < pg.R) k.lit = 1;
      const a = 0.08 + k.z * 0.12 + k.lit * 0.6;
      ctx.globalAlpha = a;
      ctx.fillStyle = k.lit > 0.1 ? '#bff6ff' : '#5fb8d8';
      ctx.beginPath(); ctx.arc(px, py, (0.5 + k.z * 0.8) * (1 + k.lit), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // lit rock mass (screen space, behind the contour lines)
    Rock.draw(ctx, this, cx, cy, z, this.rockLights());

    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.w / 2 - cx * z), dpr * (this.h / 2 - cy * z));

    this.drawWalls(ctx, view);
    for (const fl of this.flora) if (fl.x > view.x0 && fl.x < view.x1 && fl.y > view.y0 && fl.y < view.y1) fl.draw(ctx, this.time);
    const kelpVis = (k) => k.x > view.x0 - 120 && k.x < view.x1 + 120 && k.y - k.h < view.y1 + 40 && k.y > view.y0 - 40;
    for (const k of this.kelp) if (kelpVis(k)) k.draw(ctx, this.time, false);
    for (const m of this.murmurs) if (m.x > view.x0 - 90 && m.x < view.x1 + 90 && m.y > view.y0 - 90 && m.y < view.y1 + 90) m.draw(ctx, this.time, this.form());
    for (const b of this.bones) if (b.x > view.x0 - 100 && b.x < view.x1 + 100 && b.y > view.y0 - 60 && b.y < view.y1 + 60) b.draw(ctx, this.time);
    for (const v of this.vents) {
      if (v.x < view.x0 - 80 || v.x > view.x1 + 80 || v.y < view.y0 - 40 || v.y > view.y1 + v.H + 40) continue;
      if (v.heat > 0.05) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; this.clipToLight(ctx, v.cx, v.cy, 200, 48); Glow.draw(ctx, '255,150,80', v.cx, v.cy, 200, v.heat * 0.3); ctx.restore(); ctx.globalAlpha = 1; }
      v.draw(ctx, this.time);
    }
    for (const f of this.fallen) if (f.x > view.x0 - 60 && f.x < view.x1 + 60 && f.y > view.y0 - 160 && f.y < view.y1 + 60) f.draw(ctx, this.time);
    for (const b of this.bells) {
      if (b.x < view.x0 - 120 || b.x > view.x1 + 120 || b.y < view.y0 - 40 || b.y > view.y1 + b.len + 200) continue;
      if (b.ring > 0.05) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; this.clipToLight(ctx, b.cx, b.cy, 260, 48); Glow.draw(ctx, '255,190,120', b.cx, b.cy, 260, b.ring * 0.3); ctx.restore(); ctx.globalAlpha = 1; }
      b.draw(ctx, this.time);
    }
    for (const c of this.crystals) {
      if (c.x < view.x0 - 120 || c.x > view.x1 + 120 || c.y < view.y0 - 120 || c.y > view.y1 + 120) continue;
      if (c.ring > 0.03) { // a ringing crystal lights the rock around it (occluded by walls)
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; this.clipToLight(ctx, c.cx, c.cy, 150, 48);
        Glow.draw(ctx, '170,210,255', c.cx, c.cy, 150, c.ring * 0.28); ctx.restore(); ctx.globalAlpha = 1;
      }
      c.draw(ctx, this.time);
    }
    ctx.globalAlpha = 1;
    if (this.rift) this.rift.draw(ctx);
    Goals.draw(ctx, view);
    for (const s of this.shards) if (s.x > view.x0 && s.x < view.x1 && s.y > view.y0 && s.y < view.y1) s.draw(ctx);
    // flares
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.flares) {
      const fl = Math.min(1, f.life / 1.5) * (0.85 + Math.random() * 0.15);
      ctx.save(); this.clipToLight(ctx, f.x, f.y, 95, 48);
      Glow.draw(ctx, '255,220,150', f.x, f.y, 95, fl * 0.4);
      ctx.restore();
      Glow.draw(ctx, '255,250,220', f.x, f.y, 16, fl);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const e of this.enemies) if (e.x > view.x0 - 80 && e.x < view.x1 + 80 && e.y > view.y0 - 80 && e.y < view.y1 + 80) e.draw(ctx, this);
    for (const k of this.skins || []) this.drawSkin(ctx, k);
    if (this.player && (!this.player.dead || this.deathT > 1.6)) this.drawPlayer(ctx);
    for (const k of this.kelp) if (kelpVis(k)) k.draw(ctx, this.time, true); // fronds in front of you

    ctx.globalCompositeOperation = 'lighter';
    for (const pg of this.pings) pg.draw(ctx);
    // release shockwave: white ring with a trailing cyan echo (fake chromatic split)
    if (this.ripples && this.ripples.length) {
      for (const r of this.ripples) {
        const k = r.t / 0.35, a = (1 - k) * (0.35 + r.c * 0.45), rad = 20 + easeOutCubic(k) * (140 + r.c * 160);
        ctx.save(); this.clipToLight(ctx, r.x, r.y, rad + 12, 72); // the shockwave stops at rock too
        ctx.lineWidth = 2 + (1 - k) * 6 * r.c;
        ctx.strokeStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
        ctx.strokeStyle = `rgba(90,220,255,${a * 0.7})`;
        ctx.beginPath(); ctx.arc(r.x, r.y, rad * 0.9, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
    this.fx.draw(ctx, view);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (this.popups && this.popups.length) this.drawPopups(ctx, z);

    // ── screen space overlays
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!Post.on) ctx.drawImage(this.vignette, -this.w * 0.1, -this.h * 0.1, this.w * 1.2, this.h * 1.2);
    if (this.state === 'play' || this.state === 'pause') { this.drawIndicators(ctx); if (this.settings.map && !(this.finaleT > 0)) this.drawMinimap(ctx); }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,40,60,${this.flash * 0.35})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    const p = this.player;
    if (p && !p.dead && p.hp === 1 && this.state === 'play') {
      const a = 0.12 + Math.sin(this.time * 5) * 0.06;
      const gr = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.3, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.7);
      gr.addColorStop(0, 'rgba(255,0,40,0)'); gr.addColorStop(1, `rgba(255,0,40,${a})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, this.w, this.h);
    }
    if (dk > 0.35 || this.state === 'upgrade' && this.arriveT > 0) {
      const col = this.rift && this.rift.final ? '255,225,170' : '205,175,255';
      const up = this.state === 'upgrade', a = up ? 0.3 : Math.pow((dk - 0.35) / 0.65, 2.2) * 0.85;
      const gr = ctx.createRadialGradient(this.w / 2, this.h / 2, 0, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.7);
      // during the dive: a white-hot core; behind the cards: only a soft glow of the Rift's colour
      gr.addColorStop(0, up ? `rgba(${col},${a})` : `rgba(255,255,255,${a})`); gr.addColorStop(0.4, `rgba(${col},${a * (up ? 0.55 : 0.9)})`); gr.addColorStop(1, `rgba(${col},${up ? 0 : a * 0.5})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, this.w, this.h);
    }
    if (this.state === 'play' && this.arriveT > 0) { // arriving: the Rift's light drains away
      ctx.fillStyle = `rgba(${this.depthCfg.wall},${Math.pow(this.arriveT / 0.9, 2) * 0.45})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (p && p.dead) {
      ctx.fillStyle = `rgba(0,0,0,${clamp(1 - this.deathT / 2.2, 0, 0.7)})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  },

  // light sources that colour the rock: flares (warm), ringing crystals (icy), the open
  // Rift (violet / gold) and the creature's own glow. Each is occluded by walls.
  rockLights() {
    const L = [], v = this.view, p = this.player;
    const add = (x, y, r, rgb, a) => { if (a > 0.02 && x > v.x0 - r && x < v.x1 + r && y > v.y0 - r && y < v.y1 + r) L.push({ x, y, r, rgb, a }); };
    for (const f of this.flares) add(f.x, f.y, 190, '255,170,90', Math.min(1, f.life / 1.5) * (0.85 + Math.random() * 0.15));
    for (const c of this.crystals) add(c.cx, c.cy, 190, '140,200,255', c.ring);
    for (const vt of this.vents) add(vt.cx, vt.cy, 230, '255,150,80', vt.heat * 0.9);
    for (const b of this.bells) add(b.cx, b.cy, 280, '255,190,120', b.ring * 0.85);
    for (const f of this.fallen) if (!f.taken) add(f.x, f.y, 110, '255,200,140', 0.22);
    const rf = this.rift;
    if (rf && (rf.open || rf.reveal > 0.05)) add(rf.x, rf.y, 230, rf.final ? '255,210,120' : '180,130,255', (rf.open ? 0.75 + Math.sin(this.time * 3) * 0.15 : rf.reveal * 0.5));
    if (p && !p.dead && this.run) add(p.x, p.y, this.run.stats.glowR * 1.05, '150,225,255', 0.45 * (0.35 + 0.65 * (p.dim ?? 1)));
    return L;
  },

  drawPopups(ctx, z) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const q of this.popups) {
      const k = q.t / q.life, rise = easeOutCubic(Math.min(1, k * 1.4)) * 26;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : k < 0.22 ? 1.15 - ((k - 0.12) / 0.1) * 0.15 : 1;
      const a = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      ctx.font = `700 ${(q.size * pop) / Math.max(0.7, z)}px Chakra Petch, Bai Jamjuree, system-ui, sans-serif`;
      ctx.globalAlpha = a;
      ctx.fillStyle = `rgba(${q.col},0.25)`; ctx.fillText(q.text, q.x, q.y - rise + 1.5);
      ctx.fillStyle = `rgb(${q.col})`; ctx.fillText(q.text, q.x, q.y - rise);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  },

  // The sonar outline. Brightness is sampled per point from the reveal/memory grid, so lit
  // stretches fade out along the wall; points of similar brightness are stroked as one polyline.
  drawWalls(ctx, view) {
    const lv = this.level, W = lv.W, H = lv.H, R = lv.reveal, M = lv.mem, { px, py, ix, iy } = lv, q = 1 / lv.S;
    const NB = 20, memK = this.settings.contrast ? 0.3 : 0.1;
    const lantern = this.has('glowsea') ? 0.2 : 0; // Lantern Sea: every wall glows faintly
    const B = this.buckets || (this.buckets = Array.from({ length: NB }, () => []));
    for (const b of B) b.length = 0;
    const val = (k) => Math.max(R[k], M[k] * memK);
    const level = (n) => {
      const u = px[n] * q, v = py[n] * q, i = Math.min(W - 2, u | 0), j = Math.min(H - 2, v | 0), fx = u - i, fy = v - j, k = j * W + i;
      const t = val(k) * (1 - fx) + val(k + 1) * fx, b = val(k + W) * (1 - fx) + val(k + W + 1) * fx;
      return Math.max(lantern, Math.min(1, (t + (b - t) * fy) * 1.12));
    };
    const add = (l, a, b) => { if (l.length && l[l.length - 1] === a) l[l.length - 1] = b; else l.push(a, b); }; // continue across chunks
    for (const c of lv.chunks) {
      if (c.x1 < view.x0 || c.x0 > view.x1 || c.y1 < view.y0 || c.y0 > view.y1) continue;
      let prev = level(c.a), run = c.a, rb = -1;
      for (let n = c.a; n < c.b; n++) {
        const next = level(n + 1), v = (prev + next) / 2; prev = next;
        const bi = v < 0.015 ? -1 : Math.min(NB - 1, (v * NB) | 0);
        if (bi !== rb) { if (rb >= 0) add(B[rb], run, n); run = n; rb = bi; }
      }
      if (rb >= 0) add(B[rb], run, c.b);
    }
    const col = this.depthCfg.wall;
    const trace = (list, X, Y) => {
      ctx.beginPath();
      for (let r = 0; r < list.length; r += 2) { ctx.moveTo(X[list[r]], Y[list[r]]); for (let n = list[r] + 1; n <= list[r + 1]; n++) ctx.lineTo(X[n], Y[n]); }
    };
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgb(${col})`;
    // rock body: soft wide band just inside the wall
    ctx.lineWidth = 12;
    for (let b = 1; b < NB; b++) if (B[b].length) { ctx.globalAlpha = ((b + 0.5) / NB) * 0.07; trace(B[b], ix, iy); ctx.stroke(); }
    for (let b = 0; b < NB; b++) {
      if (!B[b].length) continue;
      const a = (b + 0.5) / NB;
      trace(B[b], px, py);
      if (a > 0.1) { ctx.globalAlpha = a * 0.16; ctx.lineWidth = 7; ctx.stroke(); }
      ctx.globalAlpha = Math.min(1, a * 1.1);
      ctx.lineWidth = this.settings.contrast ? 2.4 : 1.7;
      ctx.stroke();
    }
    ctx.lineJoin = 'miter';
    ctx.globalAlpha = 1;
  },

  // clip subsequent drawing to what a light at (x,y) can actually reach
  clipToLight(ctx, x, y, R, N = 64, into = 7) {
    const lv = this.level;
    ctx.beginPath();
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU, dx = Math.cos(a), dy = Math.sin(a);
      const d = Math.min(R, lv.raycast(x, y, dx, dy, R) + into); // let light touch (or soak into) the rock face
      if (k) ctx.lineTo(x + dx * d, y + dy * d); else ctx.moveTo(x + dx * d, y + dy * d);
    }
    ctx.closePath();
    ctx.clip();
  },

  // the husk left by Shed Skin: your outline, hollow, coming apart as it fades
  drawSkin(ctx, k) {
    const F = this.form(), a = Math.min(1, k.t / 0.12) * Math.min(1, (2.4 - k.t) / 0.9), s = 1 + k.t * 0.12;
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, F.glow, k.x, k.y, 60, a * 0.5);
    ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.a); ctx.scale(s, s);
    ctx.globalAlpha = a * 0.85; ctx.strokeStyle = F.mid; ctx.fillStyle = `rgba(${F.core},0.16)`; ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 1 + k.t * 3]);
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, -5); ctx.quadraticCurveTo(-22, -7 + Math.sin(k.t * 6) * 3, -34, Math.sin(k.t * 5) * 5); ctx.quadraticCurveTo(-22, 7 + Math.sin(k.t * 6) * 3, -9, 5); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  },

  drawPlayer(ctx) {
    const p = this.player, st = this.run.stats;
    const blink = p.inv > 0 && !p.dashT && Math.floor(p.inv * 14) % 2 === 0;
    ctx.globalCompositeOperation = 'lighter';
    const F = this.form();
    const dim = p.dim ?? 1;
    ctx.save(); this.clipToLight(ctx, p.x, p.y, st.glowR * 0.9 * (0.5 + 0.5 * dim));
    Glow.draw(ctx, F.glow, p.x, p.y, st.glowR * 0.9 * (0.5 + 0.5 * dim), 0.16 * dim);
    ctx.restore();
    Glow.draw(ctx, F.core, p.x, p.y, 34, (blink ? 0.25 : 0.7) * (0.45 + 0.55 * dim));
    // tail ribbon
    // one tapered shape with a soft outer sheath, smoothed through the rope's points
    const tr = p.trail, n = tr.length, tip = tr[n - 1];
    const tg = ctx.createLinearGradient(tr[0].x, tr[0].y, tip.x + 0.01, tip.y);
    tg.addColorStop(0, `rgba(${F.core},0.85)`); tg.addColorStop(0.55, `rgba(${F.core},0.4)`); tg.addColorStop(1, `rgba(${F.glow},0)`);
    ctx.fillStyle = tg;
    for (const [w, a] of [[5.6, 0.3], [2.9, 0.9]]) {
      const L = [], R = [];
      for (let i = 0; i < n; i++) {
        const A = tr[Math.max(0, i - 1)], C = tr[Math.min(n - 1, i + 1)], dx = C.x - A.x, dy = C.y - A.y, l = Math.hypot(dx, dy) || 1, h = w * Math.pow(1 - i / (n - 1), 0.8);
        L.push([tr[i].x - (dy / l) * h, tr[i].y + (dx / l) * h]); R.push([tr[i].x + (dy / l) * h, tr[i].y - (dx / l) * h]);
      }
      const P = L.concat(R.reverse());
      ctx.globalAlpha = a * (0.5 + 0.5 * dim);
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < P.length - 1; i++) ctx.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (blink) return;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.facing);
    const sw = Math.sin(p.t * 10) * 0.25 * clamp(p.speedNow / 200, 0.2, 1);
    // fins
    ctx.fillStyle = `rgba(${F.core},0.55)`;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-2, s * 5);
      ctx.quadraticCurveTo(-8, s * (13 + sw * 10), -14, s * (10 + sw * 8));
      ctx.quadraticCurveTo(-9, s * 6, -6, s * 2);
      ctx.fill();
    }
    // body
    const gr = ctx.createRadialGradient(3, -2, 1, 0, 0, 11);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, F.mid); gr.addColorStop(1, F.edge);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, TAU); ctx.fill();
    // eyes
    ctx.fillStyle = '#082233';
    ctx.beginPath(); ctx.arc(5, -3, 1.8, 0, TAU); ctx.arc(5, 3, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
    // charge ring
    if (p.charging) {
      const c = clamp((p.chargeT - 0.12) / 0.85, 0, 1);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = c >= 1 ? `rgba(255,255,255,${0.6 + Math.sin(this.time * 30) * 0.3})` : `rgba(130,235,255,${0.3 + c * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 18 + c * 22, -Math.PI / 2, -Math.PI / 2 + TAU * c); ctx.stroke();
      if (c > 0) { ctx.globalAlpha = 0.15 * c; ctx.beginPath(); ctx.arc(p.x, p.y, 18 + c * 22, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.globalCompositeOperation = 'source-over';
    }
    // under the toll: a golden ring that shrinks as the masking runs out
    if (this.tollMask > 0 && !p.dead) {
      const k = Math.min(1, this.tollMask / 0.5), u = this.tollMask / 2.6;
      ctx.globalAlpha = k * 0.6; ctx.strokeStyle = 'rgba(255,205,140,1)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, 32, -Math.PI / 2, -Math.PI / 2 + TAU * u); ctx.stroke();
      ctx.fillStyle = 'rgba(255,215,160,1)'; ctx.font = '600 9px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('♫ UNHEARD', p.x, p.y + 46);
      ctx.globalAlpha = 1;
    }
    // hidden indicator: dotted ring + label
    const hid = p.hidden ? (p.inKelp ? 1 : clamp(Math.min((p.still || 0) - 0.5, this.time - (this.depthStartT || 0) - 3) / 0.3, 0, 1)) : 0; // fades in with the real hidden state
    if (hid > 0 && !p.dead) {
      ctx.globalAlpha = hid * 0.55;
      ctx.strokeStyle = 'rgba(190,170,255,1)'; ctx.lineWidth = 1.2;
      ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.arc(p.x, p.y, 26 + Math.sin(this.time * 2) * 1.5, this.time * 0.3, this.time * 0.3 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(200,185,255,1)';
      ctx.font = '600 9px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('◌ HIDDEN', p.x, p.y - 34);
      ctx.globalAlpha = 1;
    }
    // dash cooldown pip
    if (p.dashCd > 0) {
      const f = 1 - p.dashCd / st.dashCd;
      ctx.strokeStyle = 'rgba(130,235,255,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 14, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * f); ctx.stroke();
    }
  },

  // ── Echo map: only shows rock you have actually heard ─────────────────
  drawMinimap(ctx) {
    const lv = this.level, p = this.player;
    if (!lv || !p) return;
    if (!this.mm || this.mm.level !== lv) {
      const c = document.createElement('canvas'); c.width = lv.W; c.height = lv.H;
      this.mm = { level: lv, c, g: c.getContext('2d'), img: c.getContext('2d').createImageData(lv.W, lv.H), t: 0 };
    }
    const mm = this.mm;
    mm.t -= 1 / 60;
    if (mm.t <= 0) {
      mm.t = 0.35;
      const d = mm.img.data, M = lv.mem, g = lv.g, W = lv.W;
      const [r, gg, b] = this.depthCfg.wall.split(',').map(Number);
      for (let k = 0; k < M.length; k++) {
        const o = k * 4;
        if (M[k] > 0.05 && g[k]) {
          // edge rock bright, interior rock dim
          const edge = !g[k - 1] || !g[k + 1] || !g[k - W] || !g[k + W];
          d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = edge ? 230 : 40;
        } else if (M[k] > 0.05) { d[o] = r * 0.3; d[o + 1] = gg * 0.3; d[o + 2] = b * 0.3; d[o + 3] = 40; }
        else d[o + 3] = 0;
      }
      mm.g.putImageData(mm.img, 0, 0);
    }
    const maxW = Math.min(240, this.w * 0.24), sc = maxW / lv.W;
    const w = lv.W * sc, h = lv.H * sc;
    // on touch devices the bottom-right corner belongs to the buttons
    const touchUI = document.body.classList.contains('touch');
    const x0 = touchUI ? 16 : this.w - w - 16, y0 = touchUI ? 122 : this.h - h - 34;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(2,8,16,0.8)'; // opaque enough that lit walls behind don't muddy the map
    ctx.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
    ctx.strokeStyle = 'rgba(130,235,255,0.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 4.5, y0 - 4.5, w + 9, h + 9);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mm.c, x0, y0, w, h);
    const S = lv.S, toM = (wx, wy) => [x0 + (wx / S) * sc, y0 + (wy / S) * sc];
    for (const s of this.shards) if (s.known) { const [mx, my] = toM(s.x, s.y); ctx.fillStyle = '#96fff0'; ctx.fillRect(mx - 1.5, my - 1.5, 3, 3); }
    for (const m of Goals.marks()) { const [mx, my] = toM(m.x, m.y); ctx.fillStyle = `rgb(${m.col})`; ctx.beginPath(); ctx.arc(mx, my, 3, 0, TAU); ctx.fill(); }
    if (this.rift && this.rift.known) {
      const [mx, my] = toM(this.rift.x, this.rift.y);
      ctx.fillStyle = this.rift.open ? (this.rift.final ? '#ffd98c' : '#be8cff') : '#6e6aa0';
      ctx.beginPath(); ctx.arc(mx, my, 3 + (this.rift.open ? Math.sin(this.time * 5) : 0), 0, TAU); ctx.fill();
    }
    const [px, py] = toM(p.x, p.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px, py, 2.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.3 + Math.sin(this.time * 4) * 0.2})`;
    ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  },

  // snapshot of the charted cave (what you actually heard) for the end screens
  // End-screen chart of the dive: framed on the part you explored, walls drawn as glowing
  // contours, with the entry, the Rift (if you heard it) and where you ended.
  mapSnapshot(canvas, won) {
    const lv = this.level; if (!lv || !canvas) return;
    const W = lv.W, H = lv.H, S = lv.S, M = lv.mem, G0 = lv.g;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let k = 0; k < M.length; k++) if (M[k] > 0.05) { const i = k % W, j = (k / W) | 0; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    const p = this.player;
    if (p) { const pi = p.x / S, pj = p.y / S; x0 = Math.min(x0, pi); x1 = Math.max(x1, pi); y0 = Math.min(y0, pj); y1 = Math.max(y1, pj); }
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
    const pad = 6; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round((canvas.clientWidth || 580) * dpr), ch = Math.round((canvas.clientHeight || 150) * dpr);
    canvas.width = cw; canvas.height = ch;
    const g = canvas.getContext('2d');
    // fit the explored box, keep aspect, never zoom past 7 px per tile
    const sc = Math.min(cw / (x1 - x0), ch / (y1 - y0), 7 * dpr);
    const ox = (cw - (x1 - x0) * sc) / 2 - x0 * sc, oy = (ch - (y1 - y0) * sc) / 2 - y0 * sc;
    const [r, gg, b] = this.depthCfg.wall.split(',').map(Number);
    const img = new ImageData(W, H), d = img.data;
    for (let k = 0; k < M.length; k++) {
      if (!(M[k] > 0.05)) continue;
      const o = k * 4;
      if (G0[k]) { const edge = !G0[k - 1] || !G0[k + 1] || !G0[k - W] || !G0[k + W]; d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = edge ? 235 : 40; }
      else { d[o] = r * 0.5; d[o + 1] = gg * 0.5; d[o + 2] = b * 0.5; d[o + 3] = 22; } // the water you swam through
    }
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tmp.getContext('2d').putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.save(); g.globalCompositeOperation = 'lighter'; g.filter = `blur(${(sc * 0.9).toFixed(1)}px)`; g.globalAlpha = 0.8;
    g.drawImage(tmp, ox, oy, W * sc, H * sc); g.restore(); // glow pass
    g.drawImage(tmp, ox, oy, W * sc, H * sc);
    const at = (wx, wy) => [ox + (wx / S) * sc, oy + (wy / S) * sc];
    const dot = (x, y, rad, col, ring) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, rad * 4); gr.addColorStop(0, `rgba(${col},0.55)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad * 4, 0, TAU); g.fill();
      g.fillStyle = `rgb(${col})`; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
      if (ring) { g.strokeStyle = `rgba(${col},0.7)`; g.lineWidth = dpr; g.beginPath(); g.arc(x, y, rad * 2.2, 0, TAU); g.stroke(); }
    };
    const st = lv.startTile; dot(...at((st % W) * S, Math.floor(st / W) * S), 2.2 * dpr, '160,235,255', true);
    const rf = this.rift; if (rf && (() => { const [i, j] = lv.tileOf(rf.x, rf.y); return M[j * W + i] > 0.05; })()) dot(...at(rf.x, rf.y), 3 * dpr, '190,140,255', true);
    if (p) {
      const [x, y] = at(p.x, p.y);
      if (won) dot(x, y, 4.5 * dpr, '255,217,140', true);
      else { dot(x, y, 3 * dpr, '255,90,110'); g.strokeStyle = '#ff5a6e'; g.lineWidth = 2.5 * dpr; const q = 7 * dpr; g.beginPath(); g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); g.stroke(); }
    }
  },

  drawIndicators(ctx) {
    const p = this.player;
    if (!p || p.dead) return;
    const z = this.zoom * (this.zoomMul || 1);
    const items = [];
    const rf = this.rift;
    if (rf && rf.known) items.push({ x: rf.x, y: rf.y, col: rf.final ? '255,220,140' : rf.open ? '190,140,255' : '120,110,170', size: rf.open ? 12 : 8, label: rf.open || (this.star && this.star.held) ? (rf.final ? 'HEART' : 'RIFT') : '' });
    for (const s of this.shards) if (s.known) items.push({ x: s.x, y: s.y, col: '150,255,240', size: 6 });
    items.push(...Goals.marks());
    const m = 34;
    for (const it of items) {
      const sx = (it.x - this.cam.x) * z + this.w / 2, sy = (it.y - this.cam.y) * z + this.h / 2;
      if (sx > m && sx < this.w - m && sy > m && sy < this.h - m) continue;
      const ang = Math.atan2(sy - this.h / 2, sx - this.w / 2);
      // clamp to screen-edge ellipse
      const ex = this.w / 2 - m, ey = this.h / 2 - m;
      const t = Math.min(ex / Math.abs(Math.cos(ang) || 1e-6), ey / Math.abs(Math.sin(ang) || 1e-6));
      const x = this.w / 2 + Math.cos(ang) * t, y = Math.max(this.h / 2 + Math.sin(ang) * t, Math.abs(Math.cos(ang) * t) < 170 ? 74 : 0); // clear of the depth label
      const pulse = 0.6 + Math.sin(this.time * 4) * 0.3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = `rgba(${it.col},${pulse})`;
      ctx.beginPath(); ctx.moveTo(it.size, 0); ctx.lineTo(-it.size * 0.7, -it.size * 0.7); ctx.lineTo(-it.size * 0.3, 0); ctx.lineTo(-it.size * 0.7, it.size * 0.7); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (it.label) {
        ctx.fillStyle = `rgba(${it.col},0.8)`;
        ctx.font = '600 11px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
        const d = Math.round(dist(p.x, p.y, it.x, it.y) / 10);
        ctx.fillText(`${it.label} ${d}m`, x - Math.cos(ang) * 30, y - Math.sin(ang) * 22 + 4);
      }
    }
  },
};
