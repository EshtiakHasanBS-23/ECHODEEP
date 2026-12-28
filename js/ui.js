'use strict';
// ── DOM UI: menus, HUD, toasts, upgrade cards, end screens ──────────────
const LOCK = '<svg class="lock" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.2" width="8" height="5.6" rx="1.2"/><path d="M4 5V3.6a2 2 0 0 1 4 0V5"/></svg>';
const glyph = (u, n) => `<span class="glyph" title="${u.name}">${u.icon}${n > 1 ? `<sup>${n}</sup>` : ''}</span>`;
// hints are written for a keyboard; on touch, name the buttons that are actually there
const TOUCH_WORDS = [['Swim with WASD or the arrow keys.', 'Drag on the left half to swim.'], ['Press Space (or click) to ping.', 'Tap Ping.'], ['Hold Space', 'Hold Ping'], ['Press Shift to dash.', 'Tap Dash to dart away.'], ['Dash (Shift)', 'Dash'], ['F / Right-click throws', 'The ✦ button throws'], ['(release the keys)', '(let go of the stick)']];
const touchWords = (t) => TOUCH_WORDS.reduce((s, [a, b]) => s.replace(a, b), t);
const UI = {
  $: (s) => document.querySelector(s),
  screens: ['menu', 'codex', 'howto', 'songs', 'settings', 'pause', 'upgrade', 'dead', 'win', 'prologue'],
  current: 'menu', settingsBack: 'menu', cards: [], hudCache: {}, inFlight: 0,
  toastT: 0, toastTimer: null,

  init() {
    const $ = this.$;
    const bind = (sel, fn) => {
      const el = $(sel);
      el.addEventListener('click', () => { Sound.init(); Sound.uiClick(); fn(); });
    };
    bind('#btn-play', () => { this.dive(false); delete Input.pressed.Space; delete Input.pressed.Enter; });
    bind('#btn-daily', () => this.dive(true));
    bind('#btn-howto', () => this.show('howto'));
    bind('#btn-settings', () => { this.settingsBack = 'menu'; this.show('settings'); });
    bind('#btn-howto-back', () => this.show('menu'));
    bind('#btn-codex', () => { this.renderCodex(); this.show('codex'); });
    bind('#btn-songs', () => { this.renderSongs(); this.show('songs'); });
    bind('#btn-songs-back', () => this.show('menu'));
    bind('#btn-codex-back', () => this.show('menu'));
    bind('#btn-settings-back', () => { this.show(this.settingsBack); });
    bind('#btn-resume', () => G.resume());
    bind('#btn-pause-settings', () => { this.settingsBack = 'pause'; this.show('settings'); });
    bind('#btn-pause-menu', () => G.toMenu());
    bind('#btn-retry', () => G.newRun(!!(G.run && G.run.daily)));
    bind('#btn-dead-menu', () => G.toMenu());
    bind('#btn-endless', () => G.continueEndless());
    bind('#btn-win-menu', () => G.toMenu());
    document.querySelectorAll('button').forEach((b) => b.addEventListener('mouseenter', () => Sound.uiHover()));
    // first interaction unlocks audio
    const unlock = () => Sound.init();
    window.addEventListener('pointerdown', unlock);
    // touch has no M key: tap the corner map to open the chart, tap the chart to close it
    for (const id of ['#map', '#chart']) this.$(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); Chart.toggle(); });
    window.addEventListener('keydown', unlock);
    window.addEventListener('keydown', () => document.body.classList.add('keys'), true);
    window.addEventListener('pointerdown', () => document.body.classList.remove('keys'), true);
    // keyboard shortcuts on menus
    window.addEventListener('keydown', (e) => {
      const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
      const wasMenu = G.state !== 'play';
      // arrow keys move focus between visible buttons on any menu screen
      const inField = document.activeElement && ['SELECT', 'INPUT'].includes(document.activeElement.tagName);
      if (this.current !== 'hud' && !inField && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        const scr = document.getElementById(this.current);
        const btns = scr ? Array.from(scr.querySelectorAll('button')).filter((b) => b.offsetParent !== null) : [];
        if (btns.length) {
          e.preventDefault();
          let i = btns.indexOf(document.activeElement);
          i = (i + (e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
          btns[i].focus(); Sound.uiHover();
        }
        return;
      }
      // a focused button handles Enter/Space natively (no double-activation)
      if (this.current === 'menu' && (e.code === 'Enter' || e.code === 'Space') && !onButton) { e.preventDefault(); this.dive(false); }
      else if (this.current === 'dead' && ((e.code === 'Enter' && !onButton) || e.code === 'KeyR')) G.newRun(!!(G.run && G.run.daily));
      else if ((this.current === 'howto' || this.current === 'settings' || this.current === 'codex' || this.current === 'songs') && e.code === 'Escape') {
        this.show(this.current === 'settings' ? this.settingsBack : 'menu');
        delete Input.pressed.Escape; // don't let the same press also resume the game
      }
      // a key that just started a run must not also act in-game on frame one
      if (G.state === 'play' && wasMenu) { delete Input.pressed.Space; delete Input.pressed.Enter; }
    });
    // settings controls
    const s = G.settings;
    const sliders = [['#set-master', 'master'], ['#set-music', 'music'], ['#set-sfx', 'sfx']];
    for (const [sel, key] of sliders) {
      const el = $(sel); el.value = Math.round(s[key] * 100);
      const fill = () => el.style.setProperty('--p', el.value + '%'); fill();
      el.addEventListener('input', () => {
        fill();
        s[key] = el.value / 100;
        Sound.setVolumes(s.master, s.music, s.sfx);
        Store.set('settings', s);
      });
    }
    const segBtns = document.querySelectorAll('#set-diff button');
    const paintDiff = () => segBtns.forEach((b) => b.classList.toggle('sel', b.dataset.v === (s.difficulty || 'standard')));
    paintDiff();
    segBtns.forEach((b) => b.addEventListener('click', () => {
      s.difficulty = b.dataset.v; Store.set('settings', s); paintDiff(); this.renderBest(); Sound.uiClick();
    }));
    for (const [sel, key] of [['#set-shake', 'shake'], ['#set-hints', 'hints'], ['#set-map', 'map'], ['#set-contrast', 'contrast']]) {
      const el = $(sel); el.checked = s[key];
      el.addEventListener('change', () => { s[key] = el.checked; Store.set('settings', s); });
    }
    const fxEl = $('#set-fx');
    if (fxEl) { fxEl.checked = s.fx !== false; fxEl.addEventListener('change', () => { s.fx = fxEl.checked; Store.set('settings', s); Post.apply(s.fx); }); }
    this.renderBest();
    this.initTouch();
  },

  // ── Touch: floating joystick (left half) + buttons; feeds the same Input ──
  initTouch() {
    const enable = () => document.body.classList.add('touch');
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) enable();
    window.addEventListener('touchstart', enable, { once: true, passive: true });
    const zone = this.$('#tzone'), base = this.$('#tbase'), knob = this.$('#tknob');
    let id = null, ox = 0, oy = 0;
    zone.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      zone.setPointerCapture(id);
      base.style.display = 'block'; base.style.left = ox + 'px'; base.style.top = oy + 'px';
      knob.style.transform = 'translate(0,0)';
      Sound.init();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy), max = 50;
      if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const m = Math.min(1, d / max);
      Input.touch.ax = m > 0.15 ? (dx / max) : 0; Input.touch.ay = m > 0.15 ? (dy / max) : 0;
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; Input.touch.ax = Input.touch.ay = 0; base.style.display = 'none';
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    document.querySelectorAll('.tbtn').forEach((b) => {
      const k = b.dataset.key;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); b.setPointerCapture(e.pointerId);
        if (k === 'KeyF') Input.mouse.used = false; // touch flares follow your heading, not an old tap
        Input.keys[k] = true; Input.pressed[k] = true; b.classList.add('on'); Sound.init();
      });
      const up = () => { Input.keys[k] = false; b.classList.remove('on'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('click', (e) => e.preventDefault());
    });
  },

  // gamepad menu navigation: stick/d-pad moves focus, A activates, B backs out
  padNav() {
    if (!Input.pad.active) return;
    if (Object.values(Input.pad.keys).some(Boolean)) document.body.classList.add('keys');
    if (this.current === 'prologue') { if (Input.pad.keys.Space && !Input.pad.prev.Space && this.prologueGo) this.prologueGo(); return; }
    const scr = this.current === 'hud' ? null : document.getElementById(this.current);
    if (!scr) return;
    const btns = Array.from(scr.querySelectorAll('button')).filter((b) => b.offsetParent !== null);
    if (!btns.length) return;
    let i = btns.indexOf(document.activeElement);
    const step = Input.hit('NavDown', 'NavRight') ? 1 : Input.hit('NavUp', 'NavLeft') ? -1 : 0;
    if (step) { i = i < 0 ? 0 : (i + step + btns.length) % btns.length; btns[i].focus(); Sound.uiHover(); }
    if (Input.pad.keys.Space && !Input.pad.prev.Space) { Sound.init(); (i >= 0 ? btns[i] : btns[0]).click(); delete Input.pressed.Space; }
    if (Input.pad.keys.ShiftLeft && !Input.pad.prev.ShiftLeft) {
      if (this.current === 'pause') G.resume();
      else if (this.current === 'howto' || this.current === 'codex' || this.current === 'songs') this.show('menu');
      else if (this.current === 'settings') this.show(this.settingsBack);
    }
  },

  // first-ever dive plays a short prologue; afterwards dives start immediately
  dive(daily) {
    if (Store.get('prologueSeen', false)) { G.newRun(daily); return; }
    Store.set('prologueSeen', true);
    Sound.init();
    G.state = 'prologue';
    this.show('prologue');
    const el = this.$('#prologue');
    el.classList.remove('play'); void el.offsetWidth; el.classList.add('play');
    const go = (this.prologueGo = () => {
      if (G.state !== 'prologue') return;
      window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip);
      clearTimeout(this.prologueTimer);
      G.newRun(daily);
      Input.pressed = {}; // the skip key must not also act in-game (pause, flare, dash, map…)
    });
    const t0 = performance.now();
    const skip = () => { if (performance.now() - t0 > 600) go(); };
    window.addEventListener('keydown', skip); window.addEventListener('pointerdown', skip);
    this.prologueTimer = setTimeout(go, 10500);
  },

  renderCodex() {
    const got = Store.get('codex', {}), seen = Store.get('codexSeen', {});
    const n = CODEX.filter((c) => got[c.id]).length;
    this.$('#codex-count').textContent = `${n} of ${CODEX.length} recorded`;
    this.$('#codex-grid').innerHTML = CODEX.map((c) => got[c.id]
      ? `<div class="codex-card${seen[c.id] ? '' : ' new'}" style="--c:${c.col}"><h4 style="color:rgb(${c.col})">${c.name}${seen[c.id] ? '' : '<em class="tag">New</em>'}</h4><p>${c.lore}</p></div>`
      : `<div class="codex-card locked"><h4>${c.how} ${LOCK}</h4></div>`).join('');
    // opening the codex reads the new entries: clear the badge for next time
    for (const c of CODEX) if (got[c.id]) seen[c.id] = true;
    Store.set('codexSeen', seen); this.codexBadge();
  },
  // menu badge: how many codex entries you have recorded but not yet read
  codexBadge() {
    const btn = this.$('#btn-codex'); if (!btn) return;
    const got = Store.get('codex', {}), seen = Store.get('codexSeen', {});
    const k = CODEX.filter((c) => got[c.id] && !seen[c.id]).length;
    let b = btn.querySelector('.badge');
    if (!k) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'badge'; btn.appendChild(b); }
    b.textContent = k;
  },
  // the Songs screen: gifts on top (pick one), every song below
  renderSongs() {
    const n = Songs.done().length, cur = Songs.gift(), act = Songs.active().map((s) => s.id);
    this.$('#songs-count').textContent = `${n} of ${SONGS.length} finished`;
    const box = this.$('#gifts');
    box.innerHTML = GIFTS.map((g) => {
      const ok = Songs.unlocked(g);
      return `<button class="gift${ok ? '' : ' locked'}${cur === g ? ' sel' : ''}" data-id="${g.id}" aria-pressed="${cur === g}" ${ok ? '' : 'aria-disabled="true"'}><i>${g.icon}</i><b>${g.name}</b><span>${ok ? g.desc : `Finish ${g.at - n} more song${g.at - n > 1 ? 's' : ''}`}</span></button>`;
    }).join('');
    box.querySelectorAll('.gift').forEach((b) => {
      b.addEventListener('mouseenter', () => Sound.uiHover());
      b.addEventListener('click', () => {
        const g = GIFTS.find((x) => x.id === b.dataset.id);
        if (!Songs.unlocked(g)) { Sound.uiHover(); return; }
        Sound.init(); Sound.uiClick();
        G.settings.gift = cur === g ? 'none' : g.id; Store.set('settings', G.settings); // click again to dive without one
        this.renderSongs(); const again = box.querySelector(`[data-id="${g.id}"]`); if (again) again.focus({ preventScroll: true });
      });
    });
    this.$('#songs-grid').innerHTML = SONGS.map((s) => {
      const ok = Songs.has(s.id), on = act.includes(s.id);
      return `<div class="song${ok ? ' done' : on ? ' on' : ' later'}"><i>${ok ? '✓' : '♪'}</i><span><b>${s.name}</b>${s.desc}</span>${on && !ok ? '<em class="tag">In progress</em>' : ''}</div>`;
    }).join('');
    Store.set('giftsSeen', GIFTS.filter((g) => Songs.unlocked(g)).length); this.songsBadge();
  },
  // menu badge: a gift you haven't looked at yet
  songsBadge() {
    const btn = this.$('#btn-songs'), k = GIFTS.filter((g) => Songs.unlocked(g)).length - Store.get('giftsSeen', 0);
    let b = btn.querySelector('.badge');
    if (k <= 0) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'badge'; btn.appendChild(b); }
    b.textContent = k;
  },
  songToast(text, dur) {
    const el = this.$('#toast');
    this.toast(text, dur); el.classList.add('song');
    clearTimeout(this.songTimer); this.songTimer = setTimeout(() => el.classList.remove('song'), dur * 1000 + 200);
  },
  codexToast(text, dur = 2.2) {
    const el = this.$('#toast');
    this.toast(text, dur);
    el.classList.add('codex');
    clearTimeout(this.codexTimer);
    this.codexTimer = setTimeout(() => el.classList.remove('codex'), dur * 1000 + 200);
  },

  renderForms() {
    const box = this.$('#forms');
    const cur = G.form().id;
    const label = (f) => f.ok(G.best) ? `Form: <b>${f.name}</b>` : `<b>${f.name}</b> · ${f.need} to unlock`;
    box.innerHTML = '<div class="forms-row">' + FORMS.map((f) => {
      const ok = f.ok(G.best);
      return `<button class="swatch${ok ? '' : ' locked'}${f.id === cur ? ' sel' : ''}" data-id="${f.id}" aria-label="${f.name}${ok ? '' : ', ' + f.need}" aria-pressed="${f.id === cur}" style="--c: rgb(${f.glow}); --e: ${f.edge}" ${ok ? '' : 'aria-disabled="true"'}>${ok ? '' : LOCK}</button>`;
    }).join('') + `</div><span class="forms-name">${label(G.form())}</span>`;
    box.querySelectorAll('.swatch').forEach((b) => {
      b.addEventListener('mouseenter', () => { Sound.uiHover(); const f = FORMS.find((x) => x.id === b.dataset.id); box.querySelector('.forms-name').innerHTML = label(f); });
      b.addEventListener('mouseleave', () => { box.querySelector('.forms-name').innerHTML = label(G.form()); });
      b.addEventListener('click', () => {
        const f = FORMS.find((x) => x.id === b.dataset.id);
        if (!f.ok(G.best)) { Sound.hurt && Sound.uiHover(); return; }
        Sound.init(); Sound.uiClick();
        G.settings.form = f.id; Store.set('settings', G.settings);
        this.renderForms();
      });
    });
  },

  renderBest() {
    this.renderForms();
    this.$('#btn-play').textContent = G.settings.difficulty === 'gentle' ? 'Dive (Gentle)' : 'Dive';
    const b = G.best;
    const db = Store.get('daily.' + todayKey(), 0);
    this.$('#daily-sub').textContent = db ? `Your best today: ${db.toLocaleString()}` : 'Today’s trench, the same for everyone';
    const icons = { lurker: 'Lurker', eel: 'Eel', drifter: 'Drifter', warden: 'Warden', shade: 'Shade' };
    this.$('#history').innerHTML = Store.get('history', []).map((h) =>
      `<span class="chip${h.won ? ' won' : ''}" title="Score ${h.score.toLocaleString()}${h.daily ? ', Daily Dive' : ''}${h.gentle ? ', Gentle' : ''}">${depthInfo(h.depth).m.toLocaleString()} m · ${h.won ? 'Reached the Heart' : h.killer ? icons[h.killer] : 'Left'}</span>`).join('');
    this.$('#best').innerHTML = b.depth ? `Deepest dive <b>${depthInfo(b.depth).m.toLocaleString()} m</b><span class="sep">·</span>Best score <b>${b.score.toLocaleString()}</b>` : 'Sound is your only light.';
  },

  show(name) {
    this.current = name;
    if (name === 'menu') { this.codexBadge(); this.songsBadge(); }
    const sm = this.$('#set-map'); if (sm) sm.checked = G.settings.map;
    for (const s of this.screens) this.$('#' + s).classList.toggle('active', s === name);
    this.$('#hud').classList.toggle('active', name === 'hud' || name === 'pause');
    this.$('#touch').classList.toggle('active', name === 'hud');
    if (name !== 'hud') { Input.touch.ax = Input.touch.ay = 0; }
    document.body.classList.toggle('in-game', name === 'hud');
    if (name !== 'hud') { this.$('#toast').classList.remove('show'); this.toastT = 0; }
    if (name !== 'hud' && name !== 'pause') this.$('#intro').classList.remove('play');
    if (name === 'menu') this.renderBest();
    if (name === 'pause' && G.run) {
      const r = G.run;
      const muts = UPGRADES.filter((u) => r.taken[u.id]);
      const fact = (k, v) => `<div class="fact"><span>${k}</span><b>${v}</b></div>`;
      this.$('#pause-mode').textContent = [r.daily && 'Daily Dive', r.gentle && 'Gentle'].filter(Boolean).join(' · ');
      this.$('#pause-info').innerHTML = `<div class="facts-row">${fact('Depth', r.depth)}${Goals.special() ? fact('Goal', GOALS[G.goal.id].name) : fact('Shards', `${G.levelShards} / ${G.required}`)}${fact('Score', r.score.toLocaleString())}</div>` +
        `<section><h3>Mutations</h3>${muts.length ? muts.map((u) => `<div class="mut">${glyph(u, r.taken[u.id])}<span><b>${u.name}</b>${u.desc}</span></div>`).join('') : '<p class="note">None yet. You choose one after each depth.</p>'}</section>` +
        `<section><h3>Songs</h3><div class="songbox">${Songs.rows(r)}</div></section>`;
    }
    // focus first button for keyboard users
    const first = name !== 'hud' && this.$('#' + name + ' button');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 50);
  },

  intro(d, cfg, mut, tip) {
    const el = this.$('#intro');
    el.innerHTML = `<div class="intro-name">${cfg.name}</div><div class="intro-m">Depth ${d} · ${cfg.m.toLocaleString()} m down</div>` +
      (Goals.special() ? `<div class="intro-goal"><b>${GOALS[G.goal.id].icon} ${GOALS[G.goal.id].name}</b>${GOALS[G.goal.id].desc}</div>` : '') +
      (mut ? `<div class="intro-mut"><b>${mut.name}:</b> ${mut.desc}</div>` : '') +
      (tip ? `<div class="intro-tip" style="--c:${cfg.wall}"><span>${tip[0]}</span>${tip[1]}</div>` : '') +
      (d === 1 && Songs.active().length ? `<div class="intro-songs"><b>Songs to finish</b>${Songs.active().map((s) => `<span>${s.desc}</span>`).join('')}</div>` : '');
    el.classList.remove('play'); void el.offsetWidth; el.classList.add('play');
    // a phone has room for one message at a time: name and goal first, then the tip as an ordinary hint
    if (tip && matchMedia('(max-width: 620px), (max-height: 500px)').matches) G.hintQueue.unshift({ text: tip[1], delay: 3.5 });
  },

  updateHud(force) {
    const p = G.player, run = G.run;
    if (!p || !run) return;
    const c = this.hudCache;
    const shown = Math.max(0, G.levelShards - this.inFlight);
    const key = [p.hp, run.stats.maxHp, shown, G.required, G.flaresLeft, run.depth, run.score, G.rift && G.rift.open, JSON.stringify(run.taken)].join('|');
    if (!force && c.key === key) return;
    c.key = key;
    let hearts = '';
    for (let i = 0; i < run.stats.maxHp; i++) hearts += `<span class="heart ${i < p.hp ? 'full' : 'empty'}"></span>`;
    this.$('#hud-hp').innerHTML = hearts;
    const done = shown >= G.required;
    this.$('#hud-shards').innerHTML = Goals.special() ? Goals.hud() + (shown ? `<span class="extra">◆ ${shown}</span>` : '') : `<span class="gem">◆</span> ${shown}<small> / ${G.required}</small>${done ? ` <span class="open"><b>${G.rift && G.rift.final ? 'Heart awake' : 'Rift open'}</b></span>` : ''}<span class="bar${done ? ' done' : ''}"><i style="width:${Math.min(100, (shown / Math.max(1, G.required)) * 100)}%"></i></span>`;
    this.$('#hud-depth').innerHTML = `Depth ${run.depth} <small>· ${G.depthCfg.name}${G.mut ? ' · ' + G.mut.name : ''}</small>`;
    this.$('#hud-flares').innerHTML = `<span class="fl">✦</span> ${G.flaresLeft}`;
    this.$('#hud-score').textContent = run.score.toLocaleString();
this.$('#hud-muts').innerHTML = UPGRADES.filter((u) => run.taken[u.id]).map((u) => glyph(u, run.taken[u.id])).join('');
  },
  // a gem streaks from where the shard was taken into the HUD counter, then the counter pops
  flyShard(sx, sy) {
    const target = this.$('#hud-shards');
    this.inFlight++;
    const done = () => { this.inFlight = Math.max(0, this.inFlight - 1); this.updateHud(true); this.popShard(); Sound.gemLand(Math.max(1, G.levelShards - this.inFlight)); };
    if (!target || !target.getBoundingClientRect) { done(); return; }
    const r = target.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'fly-gem'; el.textContent = '◆';
    el.style.left = sx + 'px'; el.style.top = sy + 'px';
    document.body.appendChild(el);
    const tx = r.left + 10 - sx, ty = r.top + r.height / 2 - sy;
    let fired = false;
    const fin = () => { if (fired) return; fired = true; el.remove(); done(); };
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transform = `translate(${tx}px, ${ty}px) scale(0.6)`; el.style.opacity = '0.9'; }));
    el.addEventListener('transitionend', fin, { once: true });
    setTimeout(fin, 700); // headless / background tabs may never fire transitionend
  },

  popShard() {
    const el = this.$('#hud-shards');
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  },

  toast(text, dur = 5) {
    const el = this.$('#toast');
    el.textContent = document.body.classList.contains('touch') ? touchWords(text) : text;
    el.classList.add('show');
    this.toastT = performance.now() + dur * 1000;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), dur * 1000);
  },
  toastBusy() { return performance.now() < this.toastT + 400; },

  upgrades(list) {
    this.cards = list;
    const box = this.$('#cards');
    box.innerHTML = '';
    list.forEach((u, i) => {
      const lvl = (G.run.taken[u.id] || 0);
      const b = document.createElement('button');
      b.className = u.key ? 'card key' : 'card';
      b.style.animationDelay = i * 0.12 + 's';
      const pips = Array.from({ length: u.max }, (_, k) => `<u class="${k < lvl ? 'on' : k === lvl ? 'next' : ''}"></u>`).join('');
      b.innerHTML = `<kbd class="card-key">${i + 1}</kbd><div class="card-icon">${u.icon}</div><div class="card-name">${u.name}</div><div class="card-desc">${u.desc}</div><div class="card-lvl">${u.key ? 'Adaptation: changes how you play' : u.max > 1 ? `${pips}<span>Level ${lvl + 1} of ${u.max}</span>` : 'One level'}</div>`;
      b.addEventListener('mouseenter', () => Sound.uiHover());
      b.addEventListener('click', () => this.pickCard(i));
      box.appendChild(b);
    });
    const r = G.run;
    this.$('#up-title').textContent = r.depth ? 'The current pulls you down…' : 'Something older remembers you…';
    this.$('#upgrade-sub').textContent = !r.depth ? 'Your gift: choose a mutation to begin with' : `Depth ${r.depth} cleared. Choose a mutation, then on to ${depthInfo(r.depth + 1).m.toLocaleString()} m.`;
    this.show('upgrade');
  },
  pickCard(i) {
    if (this.current !== 'upgrade' || !this.cards[i]) return;
    const u = this.cards[i];
    this.cards = [];
    Sound.uiClick();
    G.chooseUpgrade(u);
  },

  endScreen(kind, run, best) {
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const stats = `
      <div class="stat"><span>Depth reached</span><b>${depthInfo(run.depth).m.toLocaleString()} m</b></div>
      <div class="stat"><span>Echo shards</span><b>${run.shards}</b></div>
      <div class="stat"><span>Pings sent</span><b>${run.pings}</b></div>
      <div class="stat"><span>Time in the dark</span><b>${fmt(run.time)}</b></div>
      <div class="stat big"><span>Score</span><b class="count" data-to="${run.score}">0</b></div>
      ${run.daily ? `<div class="bestline">Daily Dive ${run.daily}${run.newDaily ? ' · <b style="color:var(--gold)">New daily best</b>' : ''}</div>` : ''}
      ${run.unlocked && run.unlocked.length ? `<div class="unlock"><span class="orb" style="--c:${run.unlocked[0].glow}"></span>New form unlocked: ${run.unlocked.map((f) => `<b style="color:rgb(${f.glow})">${f.name}</b>`).join(', ')}</div>` : ''}
      ${run.newBest ? '<div class="newbest"><span>New best</span></div>' : `<div class="bestline">Best: ${best.score.toLocaleString()}</div>`}`;
    if (kind === 'dead') {
      this.$('#dead-quote').textContent = pick([
        'The dark keeps what it catches.',
        'Your echo fades into the trench.',
        'Somewhere, a lure dims. Satisfied.',
        'The deep is patient. Try again.',
        'Silence was the safer song.',
      ]);
      this.$('#dead-stats').innerHTML = stats;
      const tips = {
        lurker: 'Lurkers hunt by sound. Ping smaller, use flares as decoys, and dash sideways when one winds up.',
        eel: 'Eels rattle before they strike. Stop moving the moment you hear it.',
        drifter: 'Drifters glow softly. Give their tentacles room.',
        warden: 'The Warden follows sound through stone. Keep pings small and keep moving.',
        shade: 'Shades hunt light. Stand still for a moment to dim your glow — and never throw flares near one.',
      };
      this.$('#dead-killer').innerHTML = run.killer ? `Taken by <b>${{ lurker: 'a Lurker', eel: 'an Eel', drifter: 'a Drifter', warden: 'the Warden', shade: 'a Shade' }[run.killer] || run.killer}</b>. ${tips[run.killer] || ''}` : '';
    } else { this.$('#win-stats').innerHTML = stats; }
    this.$('#' + kind + '-songs').innerHTML = Songs.rows(run) + run.gifts.map((id) => { const g = GIFTS.find((x) => x.id === id); return `<div class="unlock">New gift: <b style="color:var(--gold)">${g.name}</b></div>`; }).join('');
    this.show(kind);
    G.mapSnapshot(this.$('#' + kind + '-map'), kind === 'win'); // after show: sized to the real panel
    // rows rise in one after another, then the score counts up
    const box = this.$('#' + kind + '-stats');
    [...box.children].forEach((el, i) => { el.style.animationDelay = (0.25 + i * 0.08) + 's'; });
    box.classList.remove('reveal'); void box.offsetWidth; box.classList.add('reveal');
    const n = box.querySelector('.count'), to = +n.dataset.to, t0 = performance.now() + 650, dur = Math.min(1600, 500 + to / 20);
    const tick = (now) => {
      const k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      n.textContent = Math.round(to * e).toLocaleString();
      if (k < 1 && document.contains(n)) requestAnimationFrame(tick); else if (k >= 1 && to > 0) { n.classList.add('landed'); Sound.gemLand && Sound.gemLand(6); }
    };
    if (to > 0) requestAnimationFrame(tick); else n.textContent = '0';
  },
};
