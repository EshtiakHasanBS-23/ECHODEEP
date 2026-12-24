'use strict';
// ── Songs and gifts: lasting goals ─────────────────────────────────────
// Three songs are active at a time: the first three not yet done, easiest first. Each counts
// something within one dive (run.deeds). Finished songs are kept for good and unlock gifts, a
// starting bonus you pick on the Songs screen. Daily Dives ignore gifts so scores stay comparable.
const SONGS = [
  { id: 'gather', name: 'First Gleam', desc: 'Take 4 shards in one dive', k: 'shards', n: 4 },
  { id: 'down', name: 'Downward', desc: 'Reach depth 2', k: 'depth', n: 2 },
  { id: 'hush', name: 'Held Breath', desc: 'Stay hidden for 12 seconds in one dive', k: 'hidden', n: 12 },
  { id: 'glass', name: 'Glass Answer', desc: 'Make 3 crystals ring in one dive', k: 'ring', n: 3 },
  { id: 'whole', name: 'Nothing Left Behind', desc: 'Take every shard in a depth', k: 'full', n: 1 },
  { id: 'near', name: 'Near Thing', desc: 'Slip 2 lunges in one dive', k: 'close', n: 2 },
  { id: 'thunder', name: 'Small Thunder', desc: 'Stun 3 hunters in one dive', k: 'stun', n: 3 },
  { id: 'quiet', name: 'Quiet Throat', desc: 'Clear a depth with 10 pings or fewer', k: 'quiet', n: 1 },
  { id: 'garden', name: 'Among the Bones', desc: 'Reach depth 4', k: 'depth', n: 4 },
  { id: 'clean', name: 'Untouched', desc: 'Clear depth 3 or deeper without a wound', k: 'clean', n: 1 },
  { id: 'cold', name: 'Cold Light', desc: 'Reach depth 4 without throwing a flare', k: 'cold', n: 4 },
  { id: 'hoard', name: 'Old Sunlight', desc: 'Take 25 shards in one dive', k: 'shards', n: 25 },
  { id: 'choir', name: 'Into the Choir', desc: 'Reach depth 6', k: 'depth', n: 6 },
  { id: 'ghost', name: 'Two Depths, No Scars', desc: 'Clear 2 depths in a row without a wound', k: 'streak', n: 2 },
  { id: 'heart', name: 'The Trench Sings Back', desc: 'Touch the Heartstone', k: 'heart', n: 1 },
];
const GIFTS = [
  { id: 'ember', at: 2, icon: '✦', name: 'Warm Ember', desc: 'Begin with Spore Pouch: one more flare at every depth.', mut: 'flares' },
  { id: 'shell', at: 5, icon: '♥', name: 'Old Shell', desc: 'Begin with Nacre Shell: one more health.', mut: 'shell' },
  { id: 'sense', at: 8, icon: '☍', name: 'Keen Sense', desc: 'Begin with Predator Sense: nearby hunters shimmer.', mut: 'sense' },
  { id: 'choice', at: 12, icon: '❖', name: 'Inheritance', desc: 'Begin by choosing one of three adaptations.' },
];
const Songs = {
  done() { return this.list || (this.list = Store.get('songs', [])); },
  has(id) { return this.done().includes(id); },
  active() { return SONGS.filter((s) => !this.has(s.id)).slice(0, 3); },
  unlocked(g) { return this.done().length >= g.at; },
  gift() { return GIFTS.find((g) => g.id === G.settings.gift && this.unlocked(g)) || null; },
  progress(s, run) { return run ? Math.min(s.n, Math.floor(run.deeds[s.k] || 0)) : 0; },

  // count something you did this dive / record the best value reached this dive
  add(k, n = 1) { const r = G.run; if (r) { r.deeds[k] = (r.deeds[k] || 0) + n; this.check(); } },
  reach(k, v) { const r = G.run; if (r && v > (r.deeds[k] || 0)) { r.deeds[k] = v; this.check(); } },
  check() {
    const run = G.run; let s;
    // finishing one brings in the next, which this dive may already satisfy
    while ((s = this.active().find((q) => (run.deeds[q.k] || 0) >= q.n))) this.finish(s, run);
  },
  finish(s, run) {
    this.done().push(s.id); Store.set('songs', this.list);
    run.songs.push(s.id);
    G.hintQueue.push({ text: `♪ ${s.name} · song ${this.list.length} of ${SONGS.length}`, delay: 0, song: true, dur: 2.6 });
    const g = GIFTS.find((q) => q.at === this.list.length);
    if (g) {
      run.gifts.push(g.id);
      if (!G.settings.gift) { G.settings.gift = g.id; Store.set('settings', G.settings); } // the first one is put on for you
      G.hintQueue.push({ text: `New gift: ${g.name}. Your next dives can begin with it.`, delay: 0, song: true, dur: 3.2 });
    }
  },

  // bookkeeping at the edges of a depth
  enter(d) {
    const r = G.run; r.lvl = { hits: r.hits, pings: r.pings };
    this.reach('depth', d);
    if (!r.threw) this.reach('cold', d);
  },
  clear() {
    const r = G.run, unhurt = r.hits === r.lvl.hits;
    if (r.pings - r.lvl.pings <= 10) this.add('quiet');
    if (unhurt && r.depth >= 3) this.add('clean');
    r.streak = unhurt ? (r.streak || 0) + 1 : 0;
    this.reach('streak', r.streak);
  },

  // rows for the pause and end screens: what this dive finished, then what is still open
  rows(run) {
    const row = (s, ok) => {
      const v = ok ? s.n : this.progress(s, run);
      return `<div class="song${ok ? ' done' : ''}"><i>${ok ? '✓' : '♪'}</i><span><b>${s.name}</b>${s.desc}</span><em>${ok ? 'Done' : s.n > 1 ? v + ' / ' + s.n : ''}</em></div>`;
    };
    return run.songs.map((id) => row(SONGS.find((s) => s.id === id), true)).concat(this.active().map((s) => row(s, false))).slice(0, 3).join('');
  },
};
