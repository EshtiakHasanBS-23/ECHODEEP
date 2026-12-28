# ECHODEEP: Development Log

## Vision
A stealth and exploration roguelite where **sight is sound**. The screen is almost entirely dark. A sonar ping sends out a wavefront, computed by raycasting, that wraps around the cave and lights it briefly. The central tension: pinging lets you see, but it also tells predators where you are.

Pillars: (1) the striking look of the ping wave, (2) tension from sound being both your sight and your danger, (3) short runs you want to replay.

## Architecture
- `index.html`, `style.css`: canvas plus the DOM UI (menus, HUD, cards)
- `js/util.js`: math, seeded RNG, pre-rendered glow sprites, localStorage wrapper
- `js/audio.js`: fully procedural Web Audio (SFX, generative music, tension layer)
- `js/level.js`: cave generation, density field, marching-squares contours, DDA raycast, BFS flow fields, circle-vs-segment collision
- `js/entities.js`: Ping, Particles, Player, Drifter, Lurker, Eel, Shard, Flare, Rift
- `js/ui.js`: screens, HUD, toasts, upgrade cards, end screens
- `js/game.js`: main loop, state machine, input, gameplay rules, rendering
- `tools/playtest.js`: Playwright play-test that uses the system Chrome (`channel: 'chrome'`)

## Iteration log

### Iteration 1: first playable build
- Built the whole core loop: menu → dive → ping/charge/dash/flare → shards → rift → mutation choice → next depth → death or victory → retry.
- 8 named depths with their own color palettes, an endless mode after the win, and 13 mutations.
- Enemies: Lurker (hearing, flow-field pathing, hunting, retreat, stunned by a full-charge ping), Drifter, Eel (senses fast movement).
- Tutorial hints are triggered by context. Off-screen arrows point to the Rift and to known shards.
- **Bugs found in play-testing and fixed:**
  - The trail array got an empty slot, so `drawPlayer` crashed and the game froze.
  - A retry carried over the dead player's 0 HP.
  - The hint toast drew on top of the game-over screen.
- **Visual fix:** the walls were blocky 45° shapes. They now use a smoothed density field with interpolated marching squares, and collision uses bilinear sampling so it matches the drawn outline.
- Verified: 60 fps on the menu and in game (headless Chrome, 1280×760), and no console errors through the full scripted run.

### Iteration 2: balance bot, flora, rock body, tail
- **New tool `tools/bot.js`.** A bot plays full runs inside the real game code (synchronous simulation, about 25 game-minutes in a few seconds). It uses flow fields to path toward shards and then the Rift, pings regularly, dashes or stun-pings when hunted, and slows down near eels. It reports depth reached, damage sources, time per depth and stuck detection.
  - Baseline: average depth 5.0, Lurkers caused about 85% of hits, 0 stuck. Note: the bot knows where all shards are, so humans will do worse.
  - Lurker count per depth reduced from 1+⌊0.85d⌋ to 1+⌊0.7d⌋. Average went 5.0 → 5.75, and one run reached depth 8.
- **New mechanic:** collecting every shard in a depth heals 1 and gives +500. This rewards risky exploration.
- **Glowflora.** Kelp, coral fans and glowcaps anchor to cave floors and ceilings. A ping lights them for about 4 s and they keep a faint glow afterwards, which gives each depth its own palette and helps you navigate. The mix changes with depth.
- **Rock body.** A first try filled each grid cell, but the cell-by-cell alpha showed as visible stair steps, so it was replaced. Each wall segment now also has a wide, soft stroke offset 6 px into the rock, which reads as solid rock with a smooth falloff.
- **Tail.** Now a procedural rope chain that streams behind the body and settles naturally when idle.
- Note: a play-test once appeared to hang. Profiling showed update and render take under 1 ms per frame. It was the harness or the headless audio device, not the game. The "AudioContext encountered an error" message is from headless Chrome having no audio device.

### Iteration 3: readable Lurker attacks, close calls, the finale
- **Lurker strike is now telegraphed and dodgeable.** When hunting and within 165 px it plays a 0.5 s wind-up: it brakes, aims at you, its jaws open wide, a red aura pulses, a dashed aim line appears and it screeches. Then it lunges at 560 px/s for 0.32 s and recovers for 0.8 s. Chase speed went from 215 to 190, so the lunge is the threat rather than the bump.
- **Close call.** A lunge that misses within 80 px triggers a short slow-motion, a white ring, +50 score and a toast. Dashing at the last moment feels great.
- **Bot updated** to sidestep perpendicular to the lunge just before it fires. Results: average depth 6.25, **3/8 wins**, and hits now split evenly between Lurkers and eels. That's healthier than before, when Lurkers caused about 85% of hits.
- **Charge feel.** The camera zooms in slightly while charging a ping and kicks back out on release.
- **Flare glow** is smaller and dimmer (radius 150 → 95), so it no longer floods through walls.
- **Finale.** Touching the Heartstone at depth 8 now starts a 5.5 s set-piece. Cascading golden pulses spread from the Heart and light every wall and plant in the trench, ignoring rock. Predators freeze, the camera pulls out and the victory chord plays, then the win screen appears. The HUD shows "HEART AWAKE" instead of "RIFT OPEN" on that depth.
- New test `tools/finale.js` covers the depth-8 finale, the win screen, continuing into Endless, picking an upgrade and reaching depth 9. It passes.

### Iteration 4: eel rattle, the Warden
- **Eels telegraph.** Fast movement nearby now puts an eel into a 0.65 s *coil*. It brakes, its body trembles, its eyes flicker and it plays a new procedural rattle-hiss (`Sound.hiss`). If the player slows below 90 px/s, it calms down and ignores them for 2.2 s. Otherwise it strikes. The bot calmed eels dozens of times across 8 runs, so the counterplay works.
- **The Warden**, a final-depth leviathan: 26 bone segments with ribs and a skull, and red eye pits that are always faintly visible.
  - It **swims through rock**, so pathing can't trap it and nowhere is safe.
  - It hears pings at 1.4× range, roams in loops that tighten around the player, and can't be stunned. Flares distract it.
  - It **rumbles** (new sub-bass `Sound.rumble`), panned and attenuated so you can track it by ear, and shakes the screen when close. It also lets out a periodic red "moan" ping that briefly reveals it.
  - A hit knocks you away and sends it off for a while, with 2.2 s of invulnerability.
- Bot (now freezes when an eel coils): average depth **7.5**, 3/8 wins. 2 runs died *at* depth 8, so the final depth now plays as a climax.
- How-to screen and README updated for the eel rattle and the Warden.
- Note: the bot's closeCalls and eelCalmed counters add up across runs (a reporting quirk, not a game bug).

### Iteration 5: replay hooks
- **Daily Dive.** Caves, shard and creature placement, and upgrade offers are all seeded from the date, using `hashStr(date:depth)` and a seeded upgrade RNG. The menu button shows the date and your best for today, retrying a daily run stays daily, and the end screen marks a new daily best. Verified by `tools/daily.js`: two daily runs produce identical layouts, spawns and offers over 3 depths, and normal runs still differ.
- **Cause of death.** The game-over screen names what killed you and gives a one-line counter-tip.
- **Run history.** The last 6 dives are shown as chips on the menu: depth plus killer or ★ Heart. Daily runs have a dashed outline.
- **Tutorial hints remembered.** After a player's first real dive (reaching depth 2 or 90 s of play), returning players aren't shown the basics again. The Settings toggle still controls hints.
- `saveBest` is protected against double-saving the same run state.
- **Fixed:** the depth intro card kept animating over the main menu if you quit straight after starting.

### Iteration 6: flares A/B, gamepad, impact sparks
- **Flare A/B test.** The bot can now throw flares as decoys behind itself when a Lurker is investigating or hunting within 600 px (`node bot.js 12 flares`).
  - With flares: average depth **7.0, 5/12 wins**. Without: 6.17, 2/12 wins.
  - Flares clearly pull their weight, so no buff is needed.
- **Gamepad support.** Left stick or d-pad swims with analog input. A pings (hold to charge), B/RB/RT dash, X/LB/LT throw a flare along your heading, and Start pauses. Menus can be navigated with stick or d-pad, A selects and B goes back. The controller rumbles on damage and on full-charge pings.
  - Verified with a mocked controller in `tools/gamepad.js`: menu focus, starting a run, analog swim, ping, pause and resume all work.
  - **Bug found and fixed:** the A press that starts a run from the menu also fired a ping on the first frame. The press is now consumed by the menu.
- **Impact sparks.** Pings charged above 30% throw small sparks, in the depth's wall color, where the wavefront hits rock.

### Iteration 7: Retina and resolution sweep, unlockable forms
- **`tools/perf.js`** measures update and render cost at 800×600, 1440×900, 1920×1080 and 2560×1440, all at 2× pixel density, during a heavy scene: depth 6 with a full-charge ping every 40 frames plus flares.
  - Average JavaScript cost per frame is 0.3–0.4 ms. p95 is ≤ 0.6 ms.
  - The ~11 ms max is a one-off warm-up spike (JIT compilation and creating the glow sprites).
  - Micro-timings: a 1036 px ping raycast takes 0.15 ms, a flow-field BFS 0.08 ms, and a full-charge ping with 5 Lurkers reacting 0.3 ms. **No optimization needed.**
- **Fixed:** the zoom cap of 1.6 made 1440p and larger screens show far too much cave, with a tiny player. The cap is now 2.6, so the visible area is consistent at any resolution.
- **Unlockable forms** (cosmetic replay goals): Tidelight (default), Ember (depth 3), Verdant (depth 5), Orchid (depth 7), Heartsong (win), Voidglass (Endless Depths 2). They appear as swatches on the menu; locked ones show a padlock and their requirement. The selection is saved and changes the body, fins, tail and glow colors. The end screen announces newly unlocked forms. Wins are now counted in `best.wins`.
  - Verified by `tools/forms.js`: locked swatches can't be selected, the selection persists after a reload, the player draws in the chosen colors, and a win unlocks Heartsong.

### Iteration 8: fuzz QA, visible build
- **`tools/fuzz.js`** sends random keys (held for random durations), mouse clicks, visible-button clicks, window blurs, forced progression (taking shards, entering the rift, jumping to depth 7) and forced damage. Meanwhile a per-frame checker in the page verifies:
  - no NaN positions for the player or enemies;
  - the player is never inside rock;
  - HP is never below 0;
  - at most one menu screen is active, and none while playing.
  - Result: 240 s, **2,025 actions** covering 64 deaths, 20 upgrade screens and 228 pauses. **0 errors, 0 violations.**
- **Visible build.** Mutation icons (with stack counts) appear under your health and flares in the HUD. The pause menu shows a run summary (daily flag, depth, shards, score) and every mutation with its description.

### Iteration 9: echo map
- **Echo map (minimap)**, bottom-right. It draws **only rock you have revealed** (the `mem` array), so it fits the sound-is-sight theme: unexplored space stays black. Edge rock is bright and interior rock dim, in the depth's wall color. It shows the player (pulsing), known shards and the Rift (colored by state: locked, open or Heart).
  - It refreshes every 0.35 s from a W×H ImageData that is scaled up, so the cost is negligible.
  - M or Tab toggles it in game, and there's a Settings checkbox. It's hidden during the finale.
- Controls hint bar, how-to screen and README updated.
- Regression: play-test passes at 60 fps, and a 60 s fuzz run had 0 errors and 0 violations.

### Iteration 10: independent code review, 10 bugs fixed
An independent reviewer agent read the whole codebase without seeing my notes and reported 10 bugs. I verified each against the code, and all 10 were real:
1. **Tension music kept playing** after a win or abandon. Fixed: `Sound.setTension(0, instant)` is now called on menu, win, pause and the upgrade screen.
2. **Space or Enter on the menu fired a ping** on the first frame. Worse, Enter on the focused Dive button started the run **twice** (my handler plus the button's own click). Fixed: native button activation is respected, and a key that just started a run is consumed.
3. **Keyboard players couldn't reach most menu items** (Daily, Settings, Abandon…). Keys were blocked in every state, and Enter always meant "Dive". Fixed: keys are blocked only in play, arrow keys move focus on every menu, and Enter/Space activate the focused button.
4. **Leftover tutorial hints** showed on the main menu. Fixed: the hint queue is cleared.
5. **Abandoning during the finale** left the camera zoomed out on the menu and lost the win. Fixed: pausing is blocked during the finale, and the menu resets finale and zoom state.
6. **Escape in Settings (opened from Pause) resumed the game** instead of returning to Pause. Fixed: the Escape press is consumed.
7. **Gamepad flares aimed at an old mouse position.** Fixed: using the pad clears the mouse-aim flag.
8. **An Endless death after a win** was logged as a second win in history. Fixed: a win is logged once.
9. **Slow-motion and Twin Echo timers carried over** between depths and runs. Fixed: they're reset in `startDepth` and on the menu.
10. **Maxing every mutation**, possible around depth 30 in Endless, gave an empty upgrade screen that couldn't be left. Fixed: `offerUpgrades()` skips straight to the next depth.
- New **`tools/regress.js`** covers 11 checks for these fixes, and all pass. #1 (audio) and #7 (pad aim) are verified by code inspection only, because headless Chrome has no working audio and the aim depends on the mouse state.
- Full suite re-run: playtest, gamepad, finale, forms, daily and a 60 s fuzz all pass.

### Iteration 11: audio QA and mix rebalance
- **`tools/audio.js`**: headless Chrome has no audio device, so this swaps the page's `AudioContext` for an `OfflineAudioContext` (5 s, 44.1 kHz). It triggers each of the 20 SFX through the real `Sound` engine on its own, renders it, and reports peak, RMS dB and silent/NaN/clipping flags. Music is measured separately.
- First pass: all sounds were finite, non-silent and unclipped, **but badly balanced**. The most important gameplay cues were the quietest:
  - Lurker **screech** (lunge warning) peaked at 0.05, about 13× quieter than the growl.
  - Eel **hiss** (strike warning) peaked at 0.09.
  - **Dash** peaked at 0.017, essentially inaudible.
  - **Stun** peaked at 0.03.
  - Meanwhile the Warden **rumble** (0.57) and **growl** (0.67) were the loudest sounds in the game, and the rumble repeats every 2–4 s.
- **Rebalanced:** screech ×5, hiss ×2.5, dash ×7, stun ×4, shard call ×3, charge tick ×2, UI click ×2, hurt ×1.8, growl ×0.55, rumble ×0.5.
  - Result: every gameplay cue now peaks between 0.10 and 0.42. Warnings (screech 0.25, hiss 0.23) sit level with pings (0.26–0.32), and damage (0.28) hits as hard as a ping. Ambient threat sounds sit under them, and music peaks at 0.10.
  - The UI hover tick (0.011) is deliberately subtle.
- Regression: play-test passes at 60 fps and all `regress.js` checks pass.

### Iteration 12: blind bot, the lost-shard trap, a gentler start
- **Blind bot mode** (`node bot.js N blind [flares]`). The bot only targets shards it has actually revealed. Otherwise it explores the nearest unvisited 8×8-tile area, and it only heads for the Rift once it's open and known. This is much closer to a human's first runs than the all-knowing bot (average depth about 7).
- **Real bug found: the lost-shard trap.** In 2 of 25 blind runs the bot visited every area of the map but never revealed the last shard it needed, because the shard sat in a pocket that no ping had a clear line to. The run stalled forever. A human would hit the same wall, so this was a frustration bug, not a bot bug. Found through new stuck diagnostics in the bot (position, whether inside rock, reachability, target, flow value).
  - **Fix:** after 70 s at a depth, every undiscovered shard sends out one cyan pulse, with a panned chime, at a random moment within the next few seconds. The pulse reveals it and puts it on the arrows and the echo map, and a hint explains it. Re-run: 25 blind runs with **0 permanent stalls**.
- **Gentler start.** Blind runs sometimes died at depth 1–2. Lurker speed on depths 1–2 is now ×0.82 and ×0.90 (it was ×1.045 and ×1.09).
  - Result over 25 blind runs: **0 deaths at depth ≤ 2**, and average depth rose from 4.0 to 5.1. Depth 3 onward is unchanged.
- Regression: playtest, regress, finale and fuzz all pass.

### Iteration 13: prologue
- **First-dive prologue.** The first time a player dives (Dive or Daily, by mouse, keyboard or gamepad), four italic lines fade in over the dimmed menu scene: *"Above, the sun has gone out. / Every light in the sea was swallowed by the Hollow Heart, far below. / You are the last small glow. You cannot see — / but you can sing."*
  - It sets up the finale's "the whole trench sang back" and introduces the core verb (sound is sight). It's skippable with any key, click or gamepad A after 0.6 s, and advances on its own after 10.5 s.
  - Seen once only (`prologueSeen` in localStorage). Dives start through `UI.dive()`.
- **`tools/prologue.js`** checks that it appears on the first dive, that skipping starts the run with no stray ping, that later dives skip it, and that it auto-advances (into a daily run). It passes.
- The existing tests now pre-set `prologueSeen`. Fuzz deliberately doesn't, to cover the prologue state. Full suite passes.

### Iteration 14: currents
- **Currents**, from depth 2 onward: 2–5 per depth (`min(5, 2 + ⌊d/3⌋)`).
  - Each is a 20-point segment of the actual start→Rift route, built by walking the exit flow field, so **every current flows toward the Rift**. They work as a navigation hint as well as a speed boost.
  - They push the player hard (accel 1400 within 58 px) and drifters gently. Riding one roughly doubles your drift, and the extra speed can set off eels: risk against reward.
  - Glowing blue silt streams along each current (about 55 particles/s, only when near the screen), so currents are one of the few things visible without pinging. A first-contact hint explains them.
- Verified: counts per depth 2..8 are 2,3,3,2,4,4,4. Drifting along a current moves you 51 px in 0.67 s, up from 25 px in the first tuning.
- Balance (25 blind runs): average depth 4.5, 0 early deaths. Within noise of before; Lurkers still cause about 92% of hits and eels only 6%. The bot never deliberately rides currents, so this understates their benefit for humans.
- Regression: playtest, regress, daily (still deterministic with currents) and fuzz all pass.

### Iteration 15: visual QA across every depth
- Screenshotted all 8 depths plus Endless just after a full ping, side by side (a browser-built grid, since Pillow isn't installed). Every palette is distinct and readable. Two problems found:
  1. **Straight map edges.** Where the cave ran into the map boundary, it drew a long, perfectly straight wall (very visible on depth 3). **Fix:** the border margin is now a wavy, per-level noise function (`Level.margin`, two summed sines with random phases, 2.6–6.6 tiles). It's applied to both the initial fill and the carving. The longest straight edge run over 20 levels is now **12 tiles**; before, it could span the whole map.
  2. **Lurkers blended into warm palettes** (depths 6–8: pink and orange walls with a red Lurker). **Fix:** a soft dark radial shadow behind the Lurker body separates the silhouette from any background.
- **Balance check after the generation change**, 25 blind runs per condition: wavy margin gave average depth 4.12 with 3 early deaths; flat margin gave 4.12 with 2. So the margin doesn't affect difficulty. The true early-death rate for the blind bot is about 8–12%; the 0/25 in iteration 12 was luck.
- Daily seeds are still deterministic (the layouts changed, as expected). Playtest, regress and fuzz all pass.

### Iteration 16: the Shade and stillness, docs refresh
- **Docs refresh.** The backlog had gone stale (it repeated the flare question already answered in iteration 6, and the numbering was broken). It's rewritten as accurate *Known issues* plus *Next ideas*. The README has a new **Known issues** section, so the handoff is always ready.
- **New threat: the Shade** (from depth 4; 1 per depth, 2 from depth 6, +1 in Endless). It's a manta of living darkness: a black silhouette that **blots out light** behind it, with a violet rim when revealed and faint pale eyes.
  - It hunts **light, not sound**: a visible, unhidden player within 330 px and in line of sight.
  - Behavior: drift, then stalk at 105, then a swoop (430 px/s for 0.5 s) that damages, then a 1.3 s recovery. It **eats flares** within 420 px.
  - A full-charge ping stuns it.
- **New stealth mechanic: stillness.** After 0.8 s of moving slower than 30 px/s (and not charging), the player is *hidden*. The glow dims to about 35% (visual and reveal radius), Shades lose you after 1.1 s, and the Lurker sense radius shrinks by ×0.6. This gives the game a second stealth decision ("freeze") on top of "ping or stay quiet".
- **`tools/shade.js`** checks that the Shade stalks a moving player, that the player becomes hidden and the Shade loses them, that the swoop damages, and that it eats flares. All pass. The bot now freezes when a Shade stalks it.
- **Balance** (25 blind runs): average depth 4.12, unchanged. Damage now splits Lurker 70%, Shade 17%, eel 10%, drifter 3% (before: Lurker about 92%). This addresses known issue #3.
- How-to screen, README, death tips and history chips updated for Shades. Full suite passes.

### Iteration 17: readable stillness
- The stillness/hidden mechanic gave almost no feedback, only a subtle dim. Now, when the player becomes hidden:
  - a rotating dotted violet ring appears around them, with a small "◌ HIDDEN" label (both fade in over 0.4 s);
  - a soft breathy **hush** plays (new `Sound.hush`);
  - from depth 4 a one-time hint explains what hiding does.
  Moving clears all of it immediately.
- Verified: standing still for about 1 s sets `hidden`, and pressing a movement key clears it. The audio QA shows no silent, NaN or clipped sounds. Playtest, regress, shade and fuzz all pass. The README "How to play" section now explains stillness.

### Iteration 18: second independent review, 3 bugs fixed
A fresh reviewer agent audited only the features added since iteration 10. It ran its own headless simulation of 3,000 seeds × depths 1–10 for generation and currents (0 failures). It reported 4 items; I verified all of them:
1. **(High) A full-charge ping disabled a Shade permanently.** The stun code reset every stunned enemy to `'search'`, a state the Shade has no branch for, so it floated still forever. **Fix:** stunned Shades go back to `'drift'`, and `Shade.update` now resets any unknown state to `'drift'`.
2. **(Medium) The key that skips the prologue also acted in game on frame one.** Esc paused, F threw a flare, Shift dashed, M toggled the map. **Fix:** all pressed keys are cleared when the run starts.
3. **(Low, exploit) Swimming into a wall counted as standing still** (speed under 30), which made the player hidden while holding a direction. **Fix:** hiding also requires no keyboard or stick input.
4. **(Doc only)** The lost-shard call-out pulses once, not repeatedly. That's sufficient, because the pulse marks the shard as known and adds its arrow. The iteration 12 text is corrected.
- Tests extended to cover the fixes: `shade.js` now checks that a Shade **recovers from a stun** and that **pushing into a wall doesn't hide you**. `prologue.js` skips with **F** and checks that no flare was thrown. The full suite passes (playtest, regress, gamepad, finale, daily, fuzz, shade, prologue, blind bot).

### Iteration 19: Gentle difficulty, fair Shade swoops
- **Gentle difficulty** (Settings → Difficulty; Standard is still the default): 5 max shell instead of 3, heal 1 at the start of each depth, 3 flares instead of 2, pings 20% quieter, and all predators (Lurker, eel, Shade, Warden) 15% slower via `predMul()`.
  - **Daily Dives always use Standard**, so daily scores stay comparable.
  - The menu's Dive button reads "Dive · Gentle", history chips are tagged "· g", and the pause summary shows GENTLE.
  - `regress.js` checks Gentle's stats and Lurker speed, and that Daily and Standard ignore it.
- **Shade swoop is now telegraphed.** Found while analysing Gentle runs: Shades caused about 30% of hits there, because the swoop fired the instant you were within 150 px, with no tell. Every other predator telegraphs, so this was unfair.
  - New `windup` state: the Shade hovers for 0.5 s with wings flared wide and quivering, eyes at full brightness and a hiss. If you are hidden when the wind-up ends, it calls off the swoop.
  - **Hiding now takes 0.5 s of stillness (was 0.8 s)**, so freezing on the tell can actually work. Before, the 0.8 s hide was longer than the 0.4 s first-draft wind-up, which made it impossible.
- `shade.js` was made robust: the flare is placed on the clear line between Shade and player, and `windup` was added to the valid-state lists. It passes 3 runs in a row.
- **Balance** (blind bot, 25 runs):
  - Gentle: average depth 4.9–5.4 and 0 early deaths. In one Gentle run the bot **won**.
  - Standard: average depth 3.9, 0 early deaths.
  - The bot is a weak player (it freezes late and never rides currents), so these are lower bounds.
- Full suite passes: playtest, regress, daily, fuzz and shade.

### Iteration 20: touch controls
- **Touch controls**, shown only on touch devices (`pointer: coarse` or the first `touchstart`). They feed the same `Input` system as keyboard and gamepad.
  - The left half of the screen is a floating virtual stick that appears where your thumb lands, with analog input. It feeds `Input.touch` and also blocks hiding while held.
  - Right side: a large **PING** button (tap, or hold to charge), **DASH**, **✦** flare and **❚❚** pause.
  - The layer only shows during play, and the stick resets whenever a menu opens.
  - The keyboard hint bar is hidden on touch, and the echo map moves to the top-left so the buttons don't cover it.
- **`tools/touch.js`** runs on an emulated mobile touch device using real CDP touch events. It checks that the stick moves the player and releases, that a tap pings, that holding charges a ping, that dash and pause work, that the layer is hidden while paused, and that tapping Resume works.
  - **Bug found and fixed:** the generic `.layer.active` rule also showed the touch layer **on desktop**. A more specific rule now keeps it touch-only. Verified on both.
- Regression: playtest, regress, gamepad and fuzz all pass.

### Iteration 21: light respects rock
- The player glow and flare glow were round sprites that shone straight through thin walls (known issue #4). New `G.clipToLight(x, y, R, N)` raycasts a visibility polygon every frame (64 rays for the player, 48 per flare, each extended +7 px so light touches the rock face) and clips the glow to it. Light now stops at the rock, which strengthens the darkness and occlusion identity.
- Cost (`perf.js`, heavy scene, 2× DPR, 800×600 to 2560×1440): average frame **0.41–0.48 ms** (was 0.3–0.4), **p95 2.0–2.6 ms** (was ≤0.6), max 5.5–6.6 ms. The extra cost comes from the clip raycasts during heavy flare use. That's well inside the 16.7 ms budget for 60 fps, so it's acceptable.
- Regression: playtest, regress and fuzz all pass.

### Iteration 22: the Codex, compact menu
- **Codex of the Trench** (new menu button): 9 entries (Echo Shard, Drifter, Lurker, Deep Current, Ribbon Eel, Shade, The Rift, The Warden, The Heartstone). Each has a short italic lore line that builds out the story from the prologue: the Heart swallowed every light in the sea, currents flow toward it, and the Warden is "the first thing it devoured".
  - Entries unlock the first time you actually encounter something: an enemy revealed above 60%, a shard becoming known, touching a current, finding a Rift, or touching the Heartstone. Each unlock shows a "Codex: … recorded" toast. Locked entries show ??? and their unlock hint. Progress is saved in localStorage.
  - **`tools/codex.js`** checks that a fresh profile starts at 0/9, that a depth-4 run unlocks shard, drifter, lurker, shade, rift and current (eel too, when one is present), and that the Warden and Heartstone stay locked. It passes.
- **Menu overlap fix.** With a fifth button, short windows (around 640 px tall) put the footer on top of the form swatches. On screens up to 820 px tall the menu now uses tighter spacing and hides the footer. Verified at 1024×640, 1280×760 and 1440×900 with a full run history: no overlaps, and everything fits on screen.
- Regression: playtest, regress, gamepad and fuzz all pass.

### Iteration 23: Endless twists, one-command test suite
- **Endless mutators.** Every depth past the Hollow Heart gets a twist, announced on the intro card and in the HUD:
  - The Bloom: double drifters.
  - Hunting Season: +2 Lurkers.
  - The Eclipse: +2 Shades.
  - Eel Nest: +3 eels.
  - Riptide Depths: more currents, each 1.6× stronger.
  - Shard Storm: +4 shards.
  - Daily runs seed the twist from date and depth (verified: same mutator on repeat), and depths 1–8 never get one.
  - Verified counts over 40 generated Endless depths. For example, The Bloom gave 24 drifters against about 13 normally, Eel Nest gave 8 eels against about 4, and Shard Storm gave 18 shards against about 11.
  - Riptide's extra currents are capped by how much room the route has, so it adds about +1–2 currents in practice. The stronger push still applies.
- The drifter count is now capped at depth 12, so deep Endless levels don't overflow with jellies.
- **`tools/run-all.sh`** runs the whole suite (13 checks: playtest, regress, gamepad, touch, finale, daily, forms, prologue, shade, codex, audio, fuzz, bot) and prints PASS or FAIL for each. `./run-all.sh quick` skips the slow fuzz and bot runs. Result: **ALL TESTS PASSED**.

### Iteration 24: third independent review, plus a hardened test runner
The third review covered iterations 19–23. It found 7 issues; I verified all of them, including two of my own claims that turned out to be wrong:
1. **(Critical, tooling) `run-all.sh` could report failing tests as PASS.** It ignored exit codes and every `ERRORS <msg>` line, and several pass patterns were too weak: audio accepted 20 of 21 sounds, finale matched text that is always printed, gamepad only checked the last line, and touch and daily skipped key assertions. So the "ALL TESTS PASSED" reported in iteration 23 was weaker than it sounded.
   - **Rewritten:** a test passes only on exit 0, with no PAGEERROR, no `ERRORS` line other than "none", and **every** listed pattern matching.
   - **Self-tested** by feeding the check logic fake output (an error line, a non-zero exit, a missing pattern). All three now FAIL correctly, and a clean output passes.
2. **Freezing on the Shade's tell almost never worked**, despite what iteration 19 claimed. With drag exp(−4.1t), stopping from full speed takes about 0.5 s before stillness even starts counting, so you couldn't become hidden within the 0.5 s wind-up. **Fix:** letting go of all movement input for 0.25 s during the wind-up now calls the swoop off. `shade.js` tests this with a player still coasting at 220 px/s.
3. **Regrowth was a dead upgrade card on Gentle**, because Gentle already sets regen to 1. **Fix:** Regrowth now stacks (`regen += 1`). Tested in `regress.js`.
4. **Codex toasts overwrote tutorial hints** and important toasts such as "THE RIFT IS OPEN". **Fix:** they now queue through the hint queue, and the style timer is cleared properly.
5. **Touch flares aimed at a stale tap point.** **Fix:** the ✦ button resets mouse aiming, so flares follow your heading.
6. **Shard Storm raised the number of shards needed**, so it was not actually a lucky twist. **Fix:** the requirement now comes from the base count, so the extra 4 shards are spares. Tested in `regress.js`.
7. **Arrow keys couldn't change the Difficulty dropdown**, because the menu's arrow-key focus handler captured them. **Fix:** that handler now skips select and input fields.
- **Found while stabilising tests: the game waited for the window `load` event**, which includes the Google Fonts stylesheet. On a slow network that could leave a blank screen for a long time; it caused a 30 s timeout in one test run. **Fix:** the game now starts on `DOMContentLoaded`, so fonts load in the background and swap in. All test scripts now wait for `domcontentloaded` too.
- **Flaky Shade test fixed.** Random caves sometimes put the test Shade inside rock or out of line of sight. A `place()` helper now positions it along a clear line of sight. Result: 10/10 passes in a row, and the full `run-all.sh` passes.
- Not fixed (minor): a gamepad can't change the Difficulty dropdown. Keyboard and mouse can.

### Iteration 25: difficulty toggle works with every input
- The Difficulty dropdown, which a gamepad couldn't operate, is replaced by a two-button **Standard | Gentle** toggle. It works with mouse, keyboard (arrow keys move focus onto it), gamepad (d-pad and A) and touch.
- Verified with a mocked gamepad: starting from the menu, d-pad down ×4 then A opens Settings, d-pad down reaches Gentle, and A sets `difficulty = gentle`. The `./run-all.sh quick` suite passes.

### Iteration 26: How to Play catches up with the game
- The How to Play screen predated several systems. It gains three sections:
  - **Stillness is safety**: let go to dim your glow and hide.
  - **Read the tells**: each hunter's warning (Lurker aims with a red lure, eel rattles, Shade hovers and hisses), and that you should dash or freeze.
  - **Tips**: a full clear mends your shell, lost shards call out, and Gentle mode is under Settings.
  - It also gains a Touch controls row, and the Shade line now mentions flare-eating.
- The longer panel scrolls, so the **Back button on How to Play and the Codex is now sticky** at the panel bottom. Verified at 1024×640: Back is visible without scrolling and works. `./run-all.sh quick` passes.

### Iteration 27: Endless stress test
- Stress-tested the busiest scenes: depth 14 (maximum map size, 182×100 tiles) with each Endless mutator, at 1920×1080 and 2× pixel density, with a full-charge ping every 30 frames and a flare every 60.
  - Averages 0.37–0.59 ms per frame and p95 0.6–3.5 ms. The Bloom is the worst case, with 46 entities.
  - Some runs showed single-frame spikes of 12–43 ms. Profiling them in isolation (timing update, render, ping and flow-field separately) gave a **worst frame of 5.4 ms** (render) and flow fields at 0.1 ms. The spikes came from the harness itself: it generated up to 60 throwaway levels to land on a specific mutator, and the garbage collection of those leaked into the measured frames. Real play generates one level per depth. **No change needed.**

### Iteration 28: ping-release shockwave
- Releasing a ping charged above 30% now throws a fast shockwave from the player: a white ring with a slightly smaller cyan echo, which fakes a chromatic split. It eases out over 0.35 s, and its size, brightness and thickness scale with charge. It runs on real time, so it stays smooth during slow-motion.
- The first version drew straight through walls, contradicting the occlusion rules every other effect follows. It's now clipped with `clipToLight` (72 rays), so the shockwave only escapes through open water.
- Verified by screenshot and with `./run-all.sh quick`, which passes.

### Iteration 29: High-contrast option
- **Settings → High contrast**:
  - the floor for remembered walls rises from 10% to 30% brightness, so known cave structure stays readable after a ping fades;
  - wall lines are thicker (2.4 px instead of 1.7);
  - known shards show at 60% instead of 30%, and a known Rift at 70% instead of 35%.
  - Unrevealed space stays dark, so the core mechanic isn't trivialised.
- Verified with side-by-side screenshots of the same seeded level 6 s after a ping: remembered walls are clearly visible with the setting and faint without it. Average-luminance measurement didn't separate the two, because thin lines barely move a full-frame average, so I relied on the visual comparison.
- The README gains an **Accessibility** section. `./run-all.sh quick` passes.

### Iteration 30: charted-cave map on end screens
- The death and victory screens now show a snapshot of the cave **you actually charted** on your last depth: edge rock in the depth's wall color, with a red ✕ where you fell or a gold dot at the Heart. `G.mapSnapshot()` reuses the echo map's `mem` rendering.
- **Bug found while testing:** the global `canvas { position: fixed; inset: 0 }` rule, meant for the game canvas, stretched the snapshot across the top of the screen. **Fix:** `.endmap` now has `position: static`, a fixed height and `object-fit: contain`. Verified the map sits inside the panel. It's hidden on screens shorter than 700 px so the buttons stay visible.
- Full `./run-all.sh` (including fuzz and the bot): ALL TESTS PASSED.

### Iteration 31: README audit
- Reread the README end to end against the current game:
  - added the hunter tells, a **Replay** section (Daily Dive, unlockable forms, run history, end-screen map) and a note that the tests need **Google Chrome** installed;
  - corrected the claim that the play-test "fails on any console error". It prints them; `run-all.sh` is what fails on them.
  - Launch instructions are unchanged and still accurate: double-click `index.html`, or run `python3 -m http.server`.

### Iteration 32: a distant landscape for every depth
- **Problem, seen in a new screenshot survey (`tools/depths.js`):** the eight depths looked almost the same. Each one was thin wall lines on a dark gradient with a different tint, so the biome names ("Bone Gardens", "Abyssal Cathedral") had nothing on screen behind them.
- **New `js/backdrop.js`:** each depth now has far-off silhouettes, drawn behind the cave with slow two-layer parallax:
  - 1: horizon ridges
  - 2: towering kelp
  - 3: eroded arches
  - 4: giant ribcages
  - 5: pillars and beams
  - 6: jaws of teeth
  - 7: lancet windows, rose windows and spires
  - 8: branching veins that pulse like a heartbeat
  - Endless reuses the deeper motifs in its own tint.
  - Each set is pre-rendered once per depth into a seamless, seeded tile, so it costs one `drawImage` per layer.
- **A ping makes them loom.** The backdrop sits just above black. Every ping brightens it in proportion to charge, and it fades over about 1.5 s; arriving at a new depth gives one reveal. Sonar now shows the shape of the world beyond the cave too.
- **Kept subordinate to gameplay.** The first version was far too strong: ribs and spires read like walls. It's now painted at half resolution, blurred, sparser and much fainter, so the interactive walls always stay the brightest, crispest lines. I checked screenshots of every depth, both at rest and mid-ping.
- Fixed the hard horizontal bands on depth 1's ridges with a downward fade.
- **Echo-map panel** is more opaque (0.47 → 0.68), because lit walls behind it were muddying the map.
- **Perf** (`perf.js`): p95 is 2.3–3.5 ms up to 2560×1440@2x (was 2.0–2.6 ms). Full quick suite passes.

### Iteration 33: re-measuring the damage split (no nerf needed)
- Known issue #3 said Lurkers cause 70–90% of all hits, which suggested the hunter mix was samey. Before rebalancing, I checked the measuring tool.
- **The balance bot was cheating against Shades.** It froze the instant any Shade within 360 px started stalking, reading the hidden state directly, even when the Shade was dark and unseen. A human only notices a Shade that a ping lit up or that is close enough to see its violet rim, and needs time to react.
- `bot.js` now models that: it reacts only to a Shade it can see (`reveal > 0.2` or within 140 px), and only after 0.35 s.
- **First result** (30 blind runs): Lurker 62%, Shade 20%, eel 17%. **Correction:** that sample was too small. Over **80 runs** (after the iteration 34 clock fix) the split is **Lurker 70%, Shade 14%, eel 10%, drifter 5%**, average depth 3.89, 6/80 early deaths. Bot results swing ±10 points between 30-run samples, so I now use 80 runs for balance claims.
- So the old bot's cheat was hiding the Shade's share, not inflating the Lurker's. Lurkers really cause about 70% of damage. Part of that is because bots seldom get deep enough to meet many Shades.
- I didn't nerf the Lurker. It's the signature hunter, and the bot's skill isn't a reliable stand-in for a human's. Known issue #3 stays open, to revisit with real players.

### Iteration 34: a clean first five seconds
Looked at the opening the way a new player sees it and found two first-impression problems:
1. **"◌ HIDDEN" showed on the very first frame.** The player spawns still, so the stillness mechanic triggered under the arrival card. The dotted ring, the label and the hush sound all fired before the player had touched a key, at every depth. The label also overlapped the card's "200 M BELOW" line.
   - **Fix:** hiding is disabled for the first 3 s of a depth, while the arrival card plays.
   - The ring now follows the real `hidden` state (it used to follow the raw stillness timer) and fades in once the grace ends.
2. **The arrival card sat on top of the player** at screen centre. Moved it from 32% to 17% from the top, so the creature and its first ping stay visible.
- **Two test-harness bugs found along the way:**
  - `G.update()` doesn't advance `G.time`; only `frame()` does. `shade.js` and `bot.js` step `update` directly, so the bot could never become hidden under the new rule. Both now advance the clock.
  - `shade.js` has a new check, `noHideDuringArrival`: not hidden after 2 s still inside the grace, hidden after it.
- Verified with fresh playtest screenshots. The quick suite passes.

### Iteration 35: soft-lock audit (and a fix I reverted)
- **Trigger:** in the 80-run balance batch, one bot run sat stuck at depth 2 for 25 minutes. Its diagnostics showed it 10 tiles from a shard by the pathing grid, holding Left and barely moving. The grid works on 28 px tiles, but the player is a 9 px disc colliding with the smoothed outline, which can pinch a "1-tile gap" much narrower. A required shard behind such a pinch would soft-lock a human too.
- **New audit, `tools/reach.js`:** it builds real levels and flood-fills where the *disc* can go, checked against the actual collision segments. It then confirms the Rift and at least the required number of shards are reachable.
  - Sensitivity check: with an oversized 16 px body it does flag 3% of levels, so it can find failures.
- **The first results were wrong, and so was my fix.**
  - The first audit flagged 0.5–3% of levels at radius 10–12. I added a generator pass that placed the Rift and shards only where a 12 px disc could swim.
  - Re-auditing still failed, with *nothing* reachable at all. That exposed the real flaw: the player sometimes spawns about 10 px from a wall. With a slightly-larger test radius the flood never left its start cell, so every result was skewed.
  - After seeding the flood from all clear spots near the spawn, the **unmodified generator passes**: 0/600 levels at the real radius and 0/600 at 11 px, and the same 1/600 at 12–13 px with or without my change.
  - So I **reverted the generator change.** It cost 8–20 ms per level and fixed nothing. The stuck run was the bot's own steering, not a level bug.
- **Kept:** `reach.js` (25 levels per depth × 10 depths, about 12 s) is now part of `run-all.sh` as a permanent guard against soft-lock regressions.
- **Lesson:** sanity-check a new measuring tool against a known-good case before acting on it. I checked its sensitivity (it can fail) but not its specificity (it passes good levels), and almost shipped a fix for a bug in my own tool.

### Iteration 36: Endless twists that change the rules, and stacking
- **Problem:** all six Endless twists were "more of X": more drifters, Lurkers, Shades, eels or shards, or stronger currents. They changed the numbers, never the decisions, so long Endless runs blurred together.
- **Two new rule-changing twists:**
  - **The Hush:** hunters hear your pings at half the distance, but Lurkers move 25% faster. Quiet, careful play is rewarded and mistakes cost more.
  - **Lantern Sea:** the rock glows faintly on its own (every wall is drawn at a minimum brightness) and the echo map starts complete, so navigation is easy. But you glow too: **hiding is impossible**, so Shades always see you and Lurkers always sense you at full range. You have to fight with dash, flares and charged pings instead of freezing.
- **Stacking:** from Endless depth 5 (depth 13), two different twists combine, e.g. "Eel Nest & Lantern Sea". The HUD and intro show the pair. The mutator code moved from a single `M === id` to `G.has(id)` over `G.muts`. `G.mut` is kept (with a combined name and description when there are two) so the UI and existing tests work unchanged.
- Daily runs pick the same twists (seeded `mulberry32`).
- **New test `tools/mutators.js`** (added to `run-all.sh`) checks: one twist at depths 9–12, two distinct twists from 13, combined name, daily determinism, Hush Lurkers exactly 1.25× faster, Lantern map complete, and never hidden under Lantern even after 1.5 s still. All pass. A screenshot (`110-lantern-sea.png`) confirms the faint glowing walls and full map.

### Iteration 37: screen-by-screen polish pass
- Re-inspected every front-facing screen from fresh screenshots: menu, mutation picker, death, finale and win.
- **Menu:** the live cave drawn behind the menu ran wall lines straight through the title and buttons (one crossed "DAILY DIVE"). Added a soft radial dark pool behind the menu column. The cave still shows at the edges, but the text is clean. Verified by screenshot.
- The mutation picker, death screen (cause, tip, charted map), finale and win screen (unlocks, Endless button) needed no changes.

### Iteration 38: Singing Crystals, a second use for your voice
- **Design goal:** a ping did one thing, reveal (and make noise). The theme is "sound is your only light", so the world should *answer* sound in more than one way. Flares were the only decoy, and you only get 2–3 per depth.
- **New: Singing Crystals** (`Crystal` in `entities.js`, `G.updateCrystals`), from depth 2, 2–6 per depth (`min(6, 2 + d/2)`), anchored on the rock at least 420 px apart and away from the spawn and the Rift.
  - When any ping's wavefront washes over one, the crystal **rings**:
    - it sends out its **own echo** (a 340 px icy-blue Ping that reveals the cave around it);
    - it **glows**, with light clipped by walls, fading over about 8 s;
    - it plays a glassy bell (new `Sound.crystal`: inharmonic struck-bar partials, a pentatonic note per crystal, so a chain sings a little melody);
    - every hunter within 560 px **goes to investigate the crystal's position**.
  - So it is a **lantern and a decoy you trigger from range** with your voice, but it's loud and can wake hunters you didn't know were there.
  - A 5 s cooldown per crystal stops two crystals from echoing each other forever. Chains through *different* crystals are allowed and look great.
- Codex entry, a first-ring hint, a How-to line, a README line, and a new audio-QA entry (22 sounds, none silent or clipping).
- **New test `tools/crystal.js`** (in `run-all.sh`):
  - none at depth 1, 3–5 per depth from depth 2;
  - a small ping makes the crystal ring and emit its echo;
  - a Lurker parked 480 px away (beyond the player's ping) goes to investigate the **crystal's** position;
  - the Codex unlocks, the cooldown holds, and the glow fades.
  All pass. A screenshot (`111-crystal.png`) shows the prism cluster, glow and song rings.
- **Balance** (80 blind runs): average depth 4.00 (3.89 before), 6/80 early deaths; damage Lurker 69%, Shade 16%, eel 11%, drifter 4%. No meaningful change: the bot never uses crystals on purpose, so this only measures their passive effect. They're a tool for humans who choose to use them.
- **Fuzz** (60 s random input): 0 violations. One earlier background fuzz run stalled for 10 minutes with the browser idle (an environment hiccup, like the overnight one); the foreground re-run finished normally in 62 s.
- **Perf:** p95 is 0.9–1.3 ms up to 2560×1440@2x.

### Iteration 39: Glass Choir, a crystal build
- **New mutation, Glass Choir ❖** (max 1): Singing Crystals ring **twice as long**, and their song is a **shockwave**: hunters within 150 px of a ringing crystal (with line of sight) are stunned and knocked back, exactly like a full-charge ping.
- This turns crystals into **traps**. Ring one to lure a Lurker over; when it arrives, ping the crystal again (after its 5 s cooldown) to stun it from a safe distance. It gives players who like crystals a build to lean into, alongside Thunderclap (stun builds) and Spore Pouch (decoy builds).
- **Refactor:** the full-charge stun code moved into a shared `G.stunEnemy(e, ox, oy)`, now used by both the ping and the crystals.
- `crystal.js` now also checks that a Lurker 100 px from a crystal is stunned with Glass Choir, and that the glow lasts longer (ring above 0.6 after 4 s; a plain crystal is below 0.5). The quick suite passes. `shade.js`'s full-charge stun check confirms the refactored path.

### Iteration 40: every depth sounds different
- **Problem:** after iteration 32 every depth *looked* different, but all of them *sounded* identical: the same A1 drone and the same minor-pentatonic bells at the same density from the Twilight Shelf to the Hollow Heart.
- **New `Sound.setBiome(d)`**, called on each depth start (and reset to depth 1 on the menu). Each depth has its own:
  - **drone root, sinking as you dive:** A1 55 Hz → G1 → F1 → E1 → D1 → C♯1 → C1 → A0 27.5 Hz at the Heart. The tension pulse follows the root.
  - **bell scale:** bright major pentatonic on the shelf and in the kelp, minor in the dark and the Bone Gardens, a hirajoshi-like mode in the Vaults, a dark in-scale mode in the Choir of Teeth, an open choral voicing in the Cathedral, low minor at the Heart;
  - **bell register and density:** fewer and lower bells as you go deeper.
  - Endless cycles through the four deep keys.
  - Changes glide over about 3 s (`setTargetAtTime`), so arriving at a new depth sounds like the water changing around you.
- **Test:** `audio.js` now also renders with an offline context and checks the drone roots fall from depth 1 → 4 → 8 and that Endless is valid (`check biomes` in `run-all.sh`). The music still renders non-silent (peak 0.11), and all 22 SFX pass.
- **Caveat (known issue #1 still applies):** levels and pitches are verified by measurement, but not yet judged by ear.

### Iteration 41: GPU post-processing (premium-upgrade mission starts, on the `dev` branch)
- **New mission (2026-12-10):** take the game from "clean and readable" to "premium". All work now happens on `dev`; `main` stays as it was.
- **Diagnosis from fresh screenshots:** gameplay and UI were solid, but the world looked thin. It was neon lines over a flat blue gradient with no glow, no sense of water and no impact on big moments.
- **New `js/post.js`: a WebGL layer over the Canvas2D renderer.** The game still draws exactly as before. Post uploads the finished frame as a texture and composites:
  - **two-level bloom** (a bright pass at 1/4 resolution, a second at 1/8, separable gaussians), so sonar lines, shards, flares, crystals and the player really glow;
  - **refraction rings:** every visible ping wavefront and every charge shockwave bends the image as it passes (up to 8 rings, screen-space);
  - a **faint underwater wobble** (two-octave sine displacement, under 1 px);
  - **chromatic split,** small at rest and kicked by charged pings, damage and the low-HP heartbeat;
  - a **per-depth grade:** shadows lean toward the depth's wall hue, saturation goes up slightly, desaturates on low HP and death;
  - a shader **vignette** (replacing the 2D one when active) and fine **film grain**.
- **Safe by design:** if WebGL is missing, fails to compile, or the context is lost, the 2D canvas shows as before. New **Settings → Visual effects** toggle, saved with the other settings. The effect canvas has `pointer-events: none`, so input is unchanged.
- **Tuning from screenshots:** the first chromatic split turned full-charge wavefronts into rainbow bands, so it was cut by about 40% and the band contribution capped. Menu bloom is lower (0.7) so the live cave doesn't compete with the buttons.
- **Tests:**
  - new `tools/postfx.js` (in `run-all.sh`): layer initialises, charged-ping ripples and kick register, the Settings checkbox turns it off (fallback visible, setting persisted) and back on, frames aren't blank. Passes.
  - `perf.js` now also times `Post.render` (+`gl.finish`): about 0.1–0.13 ms per frame up to 2560×1440@2x.
  - Real rAF frame rate with a full-charge ping every 0.6 s at depth 6: **60 fps at 1280×760 and at 2560×1440@2x**, on or off.
  - Quick suite: all pass. `gamepad` failed once (`after B: play` missing), then passed 4/4 re-runs with the change and 1/1 without it, so it's a pre-existing flake.

### Iteration 42: solid, lit rock
- **Problem:** caves were outlines. Behind each wall line there was only the same water gradient, so rock and open water looked the same, and the world felt like wireframe.
- **New `js/rock.js`:**
  - **Bake (once per level, from the density field `f`).** A half-resolution stone texture is built only where f ≥ 0.5, so it matches the collision outline. It has:
    - a **rim light** band at the cave edge that fades into dark rock;
    - **two-scale mottling** from a tileable value-noise table, so it's only array lookups per pixel;
    - slanted **strata**;
    - hairline **cracks**;
    - colour that blends slate grey toward the depth's wall hue near the edge.
    The noise is seeded per level, so caves don't repeat. Bake takes about 45–90 ms inside `startDepth`, which already sits behind the depth intro card.
  - **Draw (each frame).**
    - The tile `reveal` and `mem` grids go into a tiny W×H alpha mask.
    - The rock texture is drawn into a half-resolution view buffer and masked `destination-in` by that grid, upscaled with smoothing (soft falloff).
    - The result is composited behind the contour lines.
  - So **rock appears only where sound has lit it**: brightly after a ping, faintly where remembered (stronger in High contrast and fully in Lantern Sea). The core "sound is light" rule is unchanged.
- **Tuning from screenshots:** the first pass read as a flat dark silhouette, so the rim band was widened, mottling contrast raised, and strata sharpened (cubed sine).
- **Tests:**
  - new `tools/rock.js` (in `run-all.sh`) bakes depths 1, 4, 8 and 12 (`startDepth` 47–91 ms, 42–51% of texels solid). It checks the layer is fully transparent with nothing revealed and visible when revealed, and screenshots depths 1, 3, 6 and 8 (`130-rock-d*.png`). Passes.
  - Quick suite: 17/17 pass.
  - `perf.js`: CPU frame p95 is 0.8–1.0 ms up to 2560×1440@2x (+~0.1 ms).
  - Real rAF: 60 fps at 1280×760 and 2560×1440@2x with heavy pinging.

### Iteration 43: weight on the moments that matter
- **Problem:** the key moments landed flatly. A shard burst and the counter changed instantly. A hit flashed red but the world kept going, and a stun was just particles. The Rift opening, the goal of every depth, was only a toast.
- **Changes:**
  - **Shard fly-to-HUD:** a glowing ◆ streaks from the pickup spot into the counter (an ease-in curve). The counter only ticks up and pops **when the gem lands**: `UI.inFlight` holds the shown count back. A timeout fallback covers the case where `transitionend` never fires.
  - **World pop-ups** (`G.popup`): rising, scale-popping text with a soft shadow. Used for `+100` on shards, `+500` on a full clear, `STUNNED` over a stunned enemy, and `CLOSE CALL +50` (which also replaces the close-call toast, so the hint channel stays clear).
  - **Hit-stop** (`G.hitStop`): the simulation freezes for 90 ms on damage and 45 ms on a stun while rendering continues, so effects still play. It's handled in `frame()` only, so `update()`-driven tools such as the bot are unaffected.
  - **The Rift opening is an event:** short slow-motion, a camera shake, a full refraction shockwave from the player, a chromatic kick, and the distant backdrop flashes into view.
- **Tests:**
  - new `tools/juice.js` (in `run-all.sh`): the HUD shows 0/4 while the gem is in flight and 1/4 after it lands, with no gems left over; the `+100` and `STUNNED` pop-ups appear; hit-stop is 0.09 s, the player is frozen two frames later and moves again after; the Rift opens with a shockwave and slow-mo. Screenshots `140–142` checked. Passes.
  - Quick suite 18/18. Fuzz (60 s random input): 0 violations. `perf.js` p95 is 0.8–1.0 ms (unchanged).

### Iteration 44: coloured light on the stone
- **Problem:** the rock from iteration 42 was lit only by the sonar grid, which is blocky (28 px tiles) and one colour. A flare's warm light, a ringing crystal or the open Rift didn't touch the stone. Lights floated *over* the world instead of being *in* it.
- **Change:** `G.rockLights()` gathers the light sources in view:
  - flares (warm orange, flickering);
  - ringing crystals (icy blue);
  - the Rift once seen or open (violet, or gold for the Heart, pulsing);
  - the creature's own glow (dimmer while hidden).
  `Rock.draw` now renders three half-resolution buffers:
  1. **visibility** = the sonar reveal/memory mask **plus** a soft (1−r)² white pool per light, each clipped by `clipToLight` (occluded by walls, now soaking 26 px into the rock face via a new `into` parameter);
  2. the rock texture kept only where visible;
  3. a **colour** buffer of the same occluded pools in each light's hue, cut to the rock's shape and **added** (`lighter`) so the light brightens and tints the stone. My first version used `source-atop`, which *painted* the colour over the stone and read as faint paint, so it was replaced.
- **Result:** a flare thrown against a wall makes a warm pool on the rock face. Rock lit by the creature's glow has smooth, round falloff instead of tile-shaped falloff.
- **Tests:**
  - `tools/rock.js` gains a lighting check: with sonar memory cleared, rock just inside a wall next to a flare gets brighter (alpha 2.0k → 5.7k) and warmer (red ×2.1, red/blue ratio up). Passes.
  - Screenshot `131-rock-lights.png` checked. (`132-rock-rift.png` didn't frame the Rift; that's the test's camera placement, so the Rift light still needs a framed screenshot.)
  - Quick suite 18/18. `perf.js` p95 is 0.7–1.0 ms (one 13 ms first-frame outlier at 800×600, sprite creation). Real rAF is 60 fps at 1280×760 and 2560×1440@2x.

### Iteration 45: adaptive music and sounds for the big moments
- **Problem:**
  - Iterations 41–44 gave the key moments strong visuals but no matching sound. The Rift opening, a gem landing in the HUD and a hit had none.
  - The score barely reacted to danger: the only tension layer was one thin triangle pulse.
  - Hiding (holding still) had a visual ring and a hush SFX, but the music didn't respond.
- **Changes (`js/audio.js`):**
  - **Dread layer:** a detuned minor-second sawtooth cluster (root×4, ×4·2^(1/12), ×6) through a bandpass, with slow vibrato. It's silent below tension 0.3, then swells (k^1.5) and its filter opens from 380 to about 1900 Hz as hunters close in. It follows each depth's key via `setBiome`.
  - **New music bus:** `music → duck → muffle → master`. The shared reverb return also goes through the muffle.
    - **Hiding** pulls the muffle low-pass to 750 Hz: the music and the hall's echo close in like holding your breath. Dry SFX (eel rattle, Shade hiss, Lurker screech) are **not** muffled, so gameplay cues stay readable.
    - It's reset everywhere tension resets (menu, death, win, pause).
  - **Duck:** the music dips to 30% under a hit and to 20% under the Rift opening, then breathes back.
  - **`riftOpen(final)`:** a sub boom (70→28 Hz), a rising bandpassed water rush, then an open chord in the depth's bell key (major voicing for the Heartstone).
  - **`gemLand(n)`:** a small glassy tick when the gem reaches the HUD, climbing a major scale with the shard count.
- **Tests:**
  - `tools/audio.js` now renders 27 entries (riftOpen, riftFinal, gemLand, music at full tension, hidden music) and reports a high-frequency energy figure.
  - Two levels fixed from the numbers: `gemLand` peaked at 0.027, under the music bed, so it was raised to 0.08; the dread layer was lowered from 0.085 to 0.05.
  - **Measurement pitfall:** rendering "hidden music" offline showed no high-frequency drop. The bells, the only high content, are scheduled by a real-time `setInterval` that never fires during a sub-second offline render. So that render can't show the muffle. New `node audio.js mix` check instead renders 3 s and reads the bus state: muffle 18000 → **750 Hz** when hidden, dread gain **0.05** at full tension. It's in `run-all.sh` as `mix`.
  - Quick suite: all pass. `juice` failed once while the 5-minute audio render ran alongside it, then passed 3/3 alone: hit-stop timing under heavy CPU load (the test checks a 90 ms freeze across two rAFs).
  - **Still not judged by ear (known issue #1).**

### Iteration 46: the descent is a moment
- **Problem:** touching the open Rift, the payoff of every depth, cut instantly to the mutation cards.
- **Change:**
  - New `descending` state (1.15 s) between touching the Rift and the cards:
    - the creature is caught in a **tightening, accelerating spiral** into the Rift;
    - the camera locks on and **dives in** (zoom to ~2.6×);
    - water particles rush inward;
    - refraction shockwaves pulse every 0.22 s;
    - the shake and chromatic kick build;
    - music ducks;
    - the screen **washes out** to a white core in the Rift's colour (gold for the Heart).
  - Behind the cards, a soft glow of the Rift's colour remains. The first try kept the white core there, which turned the cards' dark backdrop a muddy grey.
  - **Arrival:** the new depth opens under a tint of its own wall colour that drains away over 0.9 s.
  - Invulnerable during the dive. The next depth builds a new player, so nothing carries over.
- **Tools:** the bot steps `updateDescend` while descending; the play-test waits 2.8 s at the Rift.
- **Tests:**
  - new `tools/descend.js` (in `run-all.sh`): the state passes through `descending` (about 1 s) to `upgrade`; zoom > 1.8; the spiral radius shrinks; picking a card arrives at depth 2 in `play` with the tint fading to 0 and zoom back to 1; the player is vulnerable. Screenshots `150–153` checked. Passes.
  - Quick suite: all pass. Bot (4 blind runs): avg depth 3.5, 0 early deaths, reaches depth 3 through descents. Fuzz (40 s): 0 violations.

### Iteration 47: the Lurker becomes an anglerfish
- **Problem:** the signature predator was a single flat outline (a thin stroke with 12% fill) and the tail didn't move. When facing left it was drawn **upside down** (dorsal side down, eye underneath), because rotating by π flips the art. That bug predates this mission.
- **New `Lurker.drawBody`** (drawing only, same size, hitbox and behaviour):
  - the rear half of the body **flexes** with the swim stroke, faster while hunting or lunging;
  - the flesh has a radial gradient, lit warm from the front-top by its own lure and fading to near-black;
  - soft darker skin blotches;
  - a **throat glow** when the jaw opens (the wind-up reads even more clearly);
  - a forked, gradient tail fin that swings with the stroke;
  - 5 swaying **dorsal spines** and a **beating pectoral fin**;
  - 6 **photophores** along the flank, pulsing in a travelling wave;
  - **filled needle teeth** that part with the jaw;
  - an **eye** with a dark socket, a glowing iris (amber normally, red when hunting, ice-blue when stunned) and a white glint.
  - Stunned colours shift the whole body to cold blue.
  - **Upright fix:** mirrored vertically when facing left, so it stays dorsal-up and the lure stalk rises from its head.
- **New tool `tools/creatures.js`** poses creatures in key states (Lurker idle, hunt, wind-up, stun; eel; Shade; drifter) at 2.6× zoom and saves close-ups `160-*.png`. Used to judge the art.
- **Tests:** close-ups checked (hunt, wind-up, stun). Quick suite: all pass. `perf.js` p95 is 1.0–1.2 ms (unchanged within noise).
- **Next:** the same treatment for the eel, Shade and drifter. Check for the same upside-down problem in other creatures.

### Iteration 48: eel, Shade and drifter redrawn
- Same approach as the Lurker: drawing only, so shapes, hitboxes and behaviour are unchanged. Judged from `tools/creatures.js` close-ups.
- **Eel:** was a single stroked line with tick stripes. Now:
  - a **tapered ribbon body** (spine offset along its normals: pointed snout, thick neck, thread-thin tail) with a head-to-tail gradient;
  - a rippling **dorsal fin** membrane;
  - glowing **lateral-line dots** that pulse along the body and brighten in the coil tell.
  - Stunned turns it cold blue.
- **Shade:** was a four-point star. Now a **manta ray of darkness**:
  - leading edges sweep to the wingtips, and the trailing edges **ripple** (faster in the swoop);
  - cephalic horns and a whip tail;
  - faint **wing ribs** show only when sound lights it.
  - The body stays near-black, so it still blots out light, and it now carries a **halo of darkness** that dims everything around it.
- **Drifter:**
  - a translucent bell lit from the crown, with a scalloped rim;
  - four inner lobes glowing through;
  - two frilly oral arms and seven long trailing tentacles that stream with its drift.
- `creatures.js`: the eel pose now lays out the whole body (patrol S-curve and coil), and the crop is wider.
- **Tests:** close-ups checked (eel, eel-coil, Shade, drifter). The first eel pass had a blunt head, so the snout taper was fixed. Quick suite: all pass. `perf.js` p95 is 1.0–1.1 ms.
- **Next:** the Warden (depth-8 leviathan) is the last creature still in its original line-art style.

### Iteration 49: the Warden redrawn, plus the depth-start stall measured
- **Warden** (depth-8 leviathan), drawing only:
  - a faint red flesh envelope around the ribcage;
  - an ember heart that beats faster while it hunts;
  - crescent ribs and a tapering spine of vertebrae;
  - a proper skull with brow ridges, sockets, nostrils, jaw and fangs.
  Checked in `tools/creatures.js` close-ups; the finale test passes.
- **Rock bake made cheaper:** texture scale 0.5 → 0.36, the view buffer capped near 1400 px wide, and the baked texture handed to `createImageBitmap`.
- **Measured: the first frame after a new depth starts stalls.** At 2560x1440@2, depth 8, it took 483 → 350 ms with rock, and 217 → 167 ms without rock. It was already 120–230 ms before the rock work. Once that frame passes, play is a steady 60 fps. Mid-play spikes of about 180 ms seen while profiling came from the test harness, not the real rAF loop.

### Iteration 50: UI made sharp, then restyled
- **Why:** the user said the UI looked blurry. Causes found:
  - the WebGL post canvas ran at 1.5× while the game canvas ran at 1.75×, so it was rescaled, and Retina never got a full 2×;
  - the water wobble resampled the whole frame every frame;
  - chromatic split and grain were on even at rest;
  - CSS `backdrop-filter: blur` on overlays, a blur inside the title's breathe animation, and wide glows on small text.
- **Sharpness fixes:**
  - the post canvas now matches the source 1:1;
  - the game renders at native DPR up to 2 (backing store capped at about 8.3 MP);
  - water wobble only on the menu;
  - chromatic split only on impact, damage or low HP;
  - lighter grain;
  - no CSS blur filters;
  - tighter text shadows and font smoothing.
- **Restyle ("UI v2"):**
  - glass panels with corner brackets (red on death, gold on victory);
  - a heading underline;
  - gradient buttons with a light sweep on hover;
  - real toggle switches for checkboxes and filled sliders;
  - HUD in glass clusters: hearts and flares top-left; shards top-right with a progress bar to the Rift (turns violet when full) and a labelled score;
  - depth shown as a pill;
  - control hints as key-cap chips;
  - a glass toast with an accent edge;
  - ringed icons on the mutation cards.
- **New tool:** `tools/ui.js` captures every screen at 1440x900@2 (menu, how to play, settings, codex, HUD, pause, upgrade, death) for review.
- **Tests:** all screens reviewed at 2×; ERRORS none. Quick suite: all 20 pass. `perf.js` p95 is 0.9–1.2 ms and the post pass about 0.12 ms. Real-loop fps is 60 at 1280x760@1 and at 2560x1440@2, with effects on and off.

### Iteration 51: camera feel, and the depth-start stall understood
- **Stall investigated** with a CPU profile and a trace of the real rAF loop:
  - The 300+ ms "first frame" was a **one-off cold start**, not a cost paid at every depth: about 200 ms creating the AudioContext (headless; this happens on the first menu input in the real game), first-time JIT, and the stone noise.
  - A **warm depth change** costs about 42 ms in `startDepth`, of which the rock bake is about 45–60 ms after the change below, and drops at most one frame (33–50 ms gap). That frame falls inside the descent fade.
- **Cheaper bakes:**
  - the rock bake uses a rim lookup table and `s*s*s` instead of `exp`/`pow` per texel (80 → 59 ms cold);
  - the reverb impulse envelope uses a 1024-point table instead of `Math.pow` per sample.
- **Camera:**
  - **Smoothed look-ahead:** the lead vector has its own slower spring and is clamped, so a dash no longer jerks the view, while steady swimming still opens up space ahead (lead 0.28 → 0.36).
  - **Directional kick on damage:** a damped spring throws the view away from the hit and settles in about 0.6 s. It replaces part of the random shake (16 → 10) and respects the screen-shake setting.
  - **Close-call punch-in:** about +5% zoom that eases back, alongside the existing slow-mo.
  - **Hunted breathe-out:** while a hunter is close (tension ≥ 0.8 within 650 px) the view zooms out about 7%, so you can see where to flee. It only applies when the music already signals the hunt, so it reveals nothing new.
- **New test:** `tools/camera.js`, added to `run-all`. It checks:
  - dash smoothness: max look-ahead step 5 px per frame;
  - kick peak and settle;
  - punch 1.00 → 1.045 → 1.00;
  - hunt zoom 0.93;
  - no kick with shake off.
- **Tests:** quick suite all pass (21 checks, including camera). `perf.js` p95 is 0.8–1.2 ms. Screenshot `180-camera-hunted.png` checked.

### Iteration 52: end screens with a finish
- **Problem:** the death and victory screens worked but were flat. The route map was a few pixels in a large empty box, all stats appeared at once, and the victory button label wrapped onto two lines.
- **Route chart (`mapSnapshot`):**
  - framed on the explored region (padded, aspect kept, at most 7 px per tile), drawn at the panel's real size and DPR once the screen is shown;
  - glowing contours: a blurred additive pass under a crisp one;
  - the water you swam through is a faint wash;
  - markers for the entry (ringed cyan), the Rift (violet, only if you heard it) and the end point (gold orb on a win, red cross on death);
  - 150 px tall, with a red or gold border to match the screen.
- **Stats:**
  - rows rise in one by one;
  - the score counts up with ease-out (0.5–1.6 s), then pops with a chime (`gemLand`);
  - all of this respects `prefers-reduced-motion`.
- **Badges:**
  - "NEW BEST" is a gold pill with a shine sweep;
  - the form unlock is a soft gold chip with a pulsing orb in that form's colour (text unchanged, so the `forms` check still passes).
- **Mood:** the death screen gets a faint crimson vignette, the victory screen a warm gold one.
- **Victory button:** "Descend further (Endless)" → "Endless descent", now on one line.
- **`tools/ui.js`:** now waits for the death screen and adds a victory shot (`170-ui-win.png`). Both reviewed at 2×.
- **Tests:**
  - Quick suite: all pass except one `crystal` run, where `choirStuns` was false. It passed 4/4 reruns. The test places the Lurker at a random free spot near the crystal, so this is a flaky placement, not a regression; crystal logic is untouched.
  - `perf.js` p95 is 1.0–1.2 ms.

### Iteration 53: the ping gets a body
- **Why:** the ping is the core verb, but its sound was the same sine "bip" at any charge. Charging gave only five faint ticks.
- **Charge hum (`Sound.chargeHum`):**
  - a saw and sine pair through a resonant lowpass, keyed to the depth's bell;
  - it rises in pitch (×2) and opens (500 → 3100 Hz) as the charge builds;
  - once full, it shimmers (7 Hz tremolo) and plays a bright two-note glint.
  - Driven every frame while held, stopped on release. A 160 ms watchdog fades it out if the game stops driving it (pause, death, screen change).
- **Release, charge > 0.3:**
  - a sub thump (120 → 36 Hz);
  - a short transient click;
  - a band-passed water rush sweeping 380 → 3400 Hz.
- **Full-charge release:** a soft three-note chord in the depth's scale blooms under the echo, mostly reverb.
- **Levels (offline render):**
  - ping: peak 0.26, RMS −32.7 dB;
  - mid ping: peak 0.31, RMS −29.5 dB;
  - full ping: peak 0.36, RMS −27.7 dB;
  - full hum: peak 0.10, RMS −33 dB, lowered from −29.7 dB so it sits under the ping.
  - No clipping, silence or NaN.
- **New test:** `tools/chargehum.js`, added to the suite. It runs the real loop with the AudioContext stubbed as running and checks that the hum starts on hold, is louder at full, stops on release (and the ping fires), restarts, and fades on pause mid-charge.
- **Fixed the flaky `crystal` test.** The player drifted up to 1,460 px during the 9 s fade step, so their ping never reached the crystal and the Glass Choir check failed. The test now returns the player to their spot and tries several radii for the Lurker. 10/10 passes.
- **Tests:** quick suite 22/22 pass; audio QA counts 29 clean sounds. `perf.js` p95 is 1.0–1.1 ms.
- As before, levels are measured, not heard.

### Iteration 54: the Rift opening points the way
- **Camera glance:** when the last shard opens the Rift, the view leans toward it, holds a beat, then hands back (2.4 s; ease in 22%, hold until 60%, ease out). It also zooms out about 8%. The lean is capped at 36% of the short screen side, so you never leave the frame, and you keep full control the whole time. It is cancelled on death and reset per depth.
- **HUD fix (found in the glance screenshot):** "RIFT OPEN" ran straight into "/ 4" ("4/4RIFT OPEN"). It is now a pulsing violet pill on its own line above the count ("HEART AWAKE" at the final depth).
- **Tests:**
  - `camera.js` gains a glance check: camera-to-Rift distance falls (2353 → 2141 px), lean 166 px, player stays inside a 40 px margin, glance ends, and the camera returns to within 3 px of normal.
  - The framed screenshot `181-rift-glance.png` was reviewed: the view leans toward the Rift arrow and the pill reads cleanly. This closes the "framed Rift shot" backlog item.
  - `rock.js`: the lit-alpha threshold was 40 against a whole-view mean that varies 39–65 with the random level, and it failed once at 39.4. It is now 20; unlit stays below 1. Pre-existing flakiness, not a regression.
  - Quick suite all pass. `perf.js` p95 is 1.0–1.1 ms.

### Iteration 55: every depth sounds like a place
- **Ambience beds:** each depth gets its own sparse sound-world on top of the drone and bells. A scheduler rolls every 450 ms, the first event that hits plays, and everything is panned, distant and mostly reverb. It runs through the music bus, so the music slider, ducking under hits and the hiding muffle all apply.
  - Twilight Shelf: distant **whale-song** moans, slow **swells** overhead, drips.
  - Kelp Catacombs: woody **kelp creaks**, rising **bubble** streams.
  - Murmuring Dark: **murmurs**, formant noise that is almost voices.
  - Bone Gardens: hollow **bone wind-chime** clacks.
  - Pressure Vaults: long metallic **groans** under pressure, heavy distant **thuds**.
  - Choir of Teeth: a far **choir** holding a vibrato chord in the depth's key.
  - Abyssal Cathedral: **hydrothermal vents** breathing (rumble plus hiss), echoing drips.
  - The Hollow Heart: a slow, enormous double **heartbeat** far below.
  - Endless depths cycle the deep four.
- **Levels (offline render, 5 s window):** event peaks 0.01–0.08, RMS −42 to −53 dB. That keeps them under the music bed (peak 0.12, RMS −31 dB): noticeable, never a soundtrack. The first pass peaked around 0.01, likely inaudible, so the bus was raised ×2 and the quietest events boosted.
- **Tests:**
  - `audio.js` renders all 12 ambience events through a test-only `Sound.ambSolo()` that mutes the drone and bells. 41 clean sounds.
  - `chargehum.js` also checks that depths 1–8 select 8 distinct ambience sets and that endless depths get one. It now launches with autoplay allowed: the stubbed "running" state meant the game never called `resume()`, so Chrome sometimes left the context suspended and the hum check read zero.
  - Quick suite 22/22. `perf.js` p95 is about 1.0 ms.
- Not heard by a human yet. Event character and density are best judged by ear.

### Iteration 56: hydrothermal vents, so the deep plays differently
- **Why:** past depth 4 the biomes looked and sounded different but played the same, only harder. Vents add a timing-and-opportunity mechanic to the deep four (and endless).
- **Vent (`entities.js`):** a cracked chimney on a cave floor, only where there's open water above. Each one breathes on its own staggered 6.5–9.5 s cycle:
  - **rumble** (1.1 s tell): glow builds, small bubbles, a low rumble;
  - **erupt** (1.4 s): a shimmering column of heat 230 px high plus a bubble spray.
- **What an eruption does:**
  - **Shoves** anything in the column upward (players, drifters, lurkers); it never deals damage.
  - **Lights** a 300 px warm, wall-occluded light-ping from the chimney. It reveals the rock and creatures around it: a free look without making your own noise. The vent's heat also feeds `rockLights`, so nearby stone glows orange.
  - **Roars:** hunters within earshot hear it (loudness 520) and come to investigate. It is a lantern and a decoy, as long as you aren't standing in it.
- **Placement:** depths 5+ get min(5, d−3) vents (2–5), kept clear of the spawn, the Rift, each other and crystals.
- **New codex entry** "Hydrothermal Vent", plus a one-time hint.
- **Sounds:**
  - `ventRumble`: low noise swell and a 38 Hz sub;
  - `ventErupt`: a thump, a roaring lowpass, a rising bandpass hiss and bubble pops.
  - Both are spatialised.
- **New test** `tools/vent.js`, added to the suite. It checks:
  - spawn counts: depths 1/3/4 have none; depths 5–8 have 2/3/4/5;
  - every vent is on a floor with open water above;
  - the full cycle runs and returns to idle;
  - exactly one light-ping per eruption;
  - the player rises 79 px in 20 frames;
  - a Lurker 380 px away investigates;
  - the codex records it.
- **Screenshot** `190-vent-erupt.png` reviewed: the warm column, the ring of light painting the rock, and a Lurker with a "?" heading over.
- **Tests:** quick suite 23/23, including the bot reach and playtest runs through deep levels. Audio QA has 43 clean sounds. `perf.js` p95 is about 1.0–1.2 ms.
- **Next:** more biome-specific mechanics, such as Bone Gardens rattling bone fields that sound when brushed, or Murmuring Dark echoes that answer your ping late. A bot that uses vents as lanterns would show whether they help as much as intended.

### Iteration 57: bone fields in the Bone Gardens
- **Bone field (`entities.js`):** a drift of old bones on a cave floor, 150 px wide and 38 px tall. Each field is seeded and made of long knuckled bones, curved ribs and small skulls, and is visible when lit like other scenery.
  - **Brush through it** faster than a drift (over 70 px/s; full swim is about 232) and it **rattles**: bones jitter, dust kicks up, a dry clattering cascade plays, and every hunter within 470 px × your noise stat hears it. There is a 0.8 s cooldown.
  - **Swim above it** and it stays silent. Keyboard movement is digital, so the skill is spatial (keep off the floor), not feathering your speed.
  - **Hunters set it off too.** A Lurker or eel crossing the bones lights them and plays a spatialised rattle, so you hear where it is.
- **Placement:**
  - the Bone Gardens get 7 fields and the Choir of Teeth 3 (endless follows its biome cycle);
  - floors only, with 60 px of open water above;
  - clear of the spawn, the Rift and each other.
- New codex entry "Bone Field", plus a hint the first time a ping reveals one.
- **Fixed, found by the new tests:** `floraSpots` jitters x, so on slopes some vents and fields floated up to about 40 px above the rock. New `snapToFloor()` settles vents and bone fields onto the surface, or rejects the spot. The tests now require rock within 3 px below (16/16 runs).
- **Sound:** `rattle` was first measured at peak 0.06, too quiet for an alarm, and doubled to peak 0.14 (RMS −44 dB).
- **New test** `tools/bones.js`, added to the suite. It checks:
  - spawn counts per depth (0,0,0,7,0,3,0,0);
  - placement on floors;
  - drifting through is silent;
  - fast swimming 90 px above is silent;
  - rushing through rattles and a Lurker investigates;
  - the codex records it;
  - a Lurker crossing the bones lights them.
- **Screenshot** `191-bone-field.png` reviewed. The first pass's bones were too small and dim, so they are now about 1.5× bigger and brighter.
- **Tests:** quick suite 24/24, audio 44 clean sounds. `perf.js` p95 is 1.1 ms.

### Iteration 58: kelp beds you can hide in
- **Kelp bed (`entities.js`):** a dense stand of 8–12 tall kelp stalks, 120–170 px wide and 130–180 px tall, on the floors of the Kelp Catacombs (6 per level, depth 2 only).
  - **Inside, you are hidden even while swimming:** `p.hidden` counts in-kelp (not dashing, not charging) as well as stillness. That brings everything hiding already does: dimmed glow, Lurkers sense you at 0.6× range, Shades can't see you, and the music muffles.
  - **A dash tears through it:** a loud rustle, and hunters within 360 px × your noise stat hear it. Entering plays a soft swish.
  - **Feel:** half the stalks are drawn behind the creature and half in front, so you're visibly tucked into the fronds. Stalks lean away as you push through, and fronds sway.
- New codex entry "Kelp Bed", plus a hint on first entry. The HIDDEN ring shows straight away in kelp (no stillness wait).
- **Placement:** floors only, snapped to the surface, with 110 px of open water above and room on both sides; at least 300 px apart and clear of the Rift.
- **Sound:** `rustle` was first measured at peak 0.055, too quiet for an alarm, and doubled to peak 0.115.
- **New test** `tools/kelp.js`, added to the suite. It drives real key presses and checks:
  - spawn only at depth 2 (6 beds);
  - swimming inside at 55 px/s is hidden and the codex records it;
  - a dash inside breaks hiding and a Lurker investigates;
  - swimming outside is not hidden.
- **Screenshot** `192-kelp-bed.png` reviewed: the creature among swaying fronds on the cavern floor.
- **Tests:** quick suite 25/25. `perf.js` p95 is 1.0 ms at depth 6 and 0.8–1.1 ms at depth 2 (with kelp).

### Iteration 59: the Murmuring Dark answers back
- **Murmur pocket (`entities.js`):** a knot of open water (4 per level at depth 3, spread at least 520 px apart and away from the spawn and the Rift), marked by a slow ring of violet motes when lit.
  - **Your ping wakes it:** only your own pings count; crystal, vent and phantom echoes have a `src` and are ignored. After 0.55 s a **phantom of you** appears there for 2.6 s: your form's glow and a hollow, wavering outline of the creature. It pings back with a violet echo (280 px) that reveals what is around the pocket.
  - **Hunters chase the phantom:** loudness 500 at the pocket. In the test a Lurker's target lands 0 px from the pocket, 200 px from you.
  - 6 s cooldown per pocket.
  - **Play:** ping from cover to throw a decoy somewhere else, or scout a pocket's surroundings remotely. It also makes depth 3 feel eerie: something out there is wearing your light.
- New codex entry "Murmur Pocket", plus a hint the first time a phantom answers within 1300 px.
- **Sound** `murmurEcho`: two narrow formant-noise bands (a breathy whisper) plus your ping's tone detuned and falling. Spatialised; peak 0.10, under the ping's 0.26.
- **New test** `tools/murmur.js`, added to the suite. It checks:
  - spawn only at depth 3 (4 pockets);
  - foreign echoes are ignored;
  - the phantom is delayed, then appears with its echo ping;
  - the Lurker investigates the pocket, not you;
  - the codex records it;
  - the cooldown holds.
- **Screenshot** `193-murmur-phantom.png` reviewed: the ghost outline reads as a copy of the creature. In the shot a Lurker overlapped the player because of test setup.
- **Tests:** quick suite 26/26; audio 46 clean sounds. `perf.js` p95 is 1.0–1.2 ms.
- With this, depths 2 (kelp), 3 (murmurs), 4 (bones) and 5+ (vents) each have a mechanic of their own.

### Iteration 60: teach each depth's mechanic
- **Title-card tips (`game.js`, `ui.js`):** each depth's intro card now carries a one-line tip pill in that depth's wall colour, naming its mechanic (kelp hides you, the dark repeats your pings, bone fields rattle, vents erupt, the Warden hears through stone). Endless depths reuse the tip of the biome they cycle through.
- **Codex "NEW" markers:** entries you have unlocked but not yet read get a NEW tag and a coloured frame; the menu's Codex button shows a badge with the unread count. Opening the codex marks them read and clears the badge (stored in `codexSeen`).
- **Fix: codex and how-to Back button.** With many entries the panel overflowed at 1280×800 and the Back button was clipped, then squeezed to 26 px. It now stays pinned at the panel's bottom at full height (48 px, inside the viewport).
- **Test fix `tools/kelp.js`:** it failed 2 of 4 runs under load. Cause: fixed 80–160 ms key holds, and the Lurker placed at ~358 px, on the edge of the dash's 360 px hearing range. It now waits for the state to appear, and the Lurker sits at ~290 px. Six reruns in a row pass. No game code changed for this.
- **Screenshots reviewed:** `194-intro-d*.png` (tips at depths 2, 3, 4, 8), `195-codex-badge.png` (badge showing 3), `196-codex-new.png` (NEW tags, Back button fully visible).
- **Tests:** quick suite 25/26 on the first run (only the kelp flake above), then kelp 6/6 alone; `playtest.js` no errors. `perf.js` p95 1.1–1.3 ms at 800×600 to 2560×1440 @2x.

### Iteration 61: the Cathedral's great bells
- **Great bell (`entities.js`, `game.js`):** two per level in the Abyssal Cathedral (depth 7, and the endless depths that cycle back to it). Each hangs from the vault on a chain with room to swing, at least 900 px apart and away from the spawn and the Rift. Drawn as bronze: a waisted body with bands and a flared lip, a crown loop, a lagging clapper, and a bright strike line on the toll.
  - **Its own clock:** every 17–22 s it swings for 1.2 s (the tell, with a creak), then **tolls**. The toll sends a slow, dim amber wave (1050 px) across the cathedral and lights the rock around the bell.
  - **The toll masks you:** for 2.6 s after a toll, nothing you do is heard: pings, dashes, kelp rustles and bone rattles. All four now go through one helper, `G.youHeard(loud)`. A shrinking gold ring and "♫ UNHEARD" under the player show the window. Hunters still see you, and eels still feel the tremor, which doesn't go through hearing.
  - **Play:** the Cathedral gets a rhythm: wait for the bell, then ping big or dash. It's the first mechanic that rewards timing rather than placement, and it differs from crystals and murmur pockets, which are both decoys.
- **Codex** "Great Bell" entry (15 entries now), a one-time hint, and the depth-7 title-card tip: "When the great bell tolls, nothing hears you. Be loud then."
- **Sound:** `bellSwing` (three iron creaks plus a pre-hum, peak 0.075) and `bellToll` (a strike transient plus a real bell's partials: hum, prime, minor-third tierce, quint, nominal and upper partials, each with its own decay and a slow beating pair; peak 0.34, a little above the ping's 0.27). The first measurement gave the toll 0.50 and the swing 0.04; both were rebalanced.
- **New test `tools/bell.js`**, added to the suite. It checks:
  - bells spawn only at depths 7 and 11;
  - each hangs from rock into open water;
  - the swing comes before the toll;
  - the toll emits its wave and records the codex entry;
  - a Lurker 340 px away stays idle when you ping under the toll, and investigates the same ping once the mask has run out.
- **Screenshots** `197-bell-toll.png` and `197b-bell-you.png` reviewed: the bell on its chain, the toll wave, the gold ring and label. The first version's glow washed out the bell, so it was reduced.
- **Test fix `tools/crystal.js`:** it failed 2 of 14 runs with `res.home` undefined, because on some random depth-4 layouts no open spot with line of sight lay 60–120 px from the crystal. It now searches 35–180 px. This was not caused by the bells (depth 4 has none); 5 of 5 pass after the fix.
- **Tests:** quick suite 27 checks: all passed except that crystal flake, which passed 5 of 5 alone after the fix. Audio: 48 clean sounds. `playtest.js` reported no errors. `perf.js` p95 is 1.0–1.4 ms from 800×600 to 2560×1440 @2x.

### Iteration 62: fallen lights in the Hollow Heart
- **Fallen light (`entities.js`, `game.js`):** three per level in the Hollow Heart (depth 8, and endless depth 12), spread 600 px apart and away from the spawn and the Heartstone. They are the remains of creatures that came down before you: a curled ashen husk with frayed fins and ash motes rising, and a small ember that beats slowly and is always faintly visible in the dark (it also lights the rock a little).
  - **Touch it:** you mend one shell (+1 ♥), or gain a flare at full health. The soul rises away in a burst of motes. Each can be taken once.
  - **The cost:** its last song is a 650 px cry at the husk. Every hunter in range investigates, and the Warden hunts it (it hears at 1.4× range). The cry isn't your noise, so a bell's toll can't hide it.
  - **Play:** the final depth gets a real decision: heal now and pull the Warden here, or save it. Taking one and swimming away also works as a decoy for the Warden. It adds a story beat too: you are not the first.
- **Codex** "Fallen Light" (16 entries), a hint the first time a ping reveals one, and the depth-8 tip: "Fallen lights mend you, but their last song wakes the Warden."
- **Sound** `fallenSong`: a rising choir sigh (three voices, root, fifth and octave, sliding up), a breathy band and a glassy run upward.
- **New test `tools/fallen.js`**, added to the suite. It checks:
  - spawn only at depths 8 and 12;
  - each sits in open water;
  - it isn't taken from 60 px away;
  - touching one heals 1 → 2 and records the codex entry;
  - the Warden's target is the husk (0 px);
  - each can be taken only once;
  - at full health it gives a flare.
- **Screenshots** `198-fallen-light.png` and `198b-fallen-taken.png` reviewed. The first husk was too small and faint to read, so it was scaled 1.6× with a brighter ember; the "+1 ♥" popup overlapped the HIDDEN label and was raised.
- **Test fix `tools/kelp.js`:** the "dash in kelp is loud" check still failed about 1 run in 5. The Lurker it relied on sometimes ended up 900–1700 px away between setup and the dash, while idle, in the same level and still in the enemy list. I did not find what moves it. Its idle drift is 30 px/s and collision doesn't teleport. It is **logged as an open question below**. The test now checks the mechanic directly: it records every noise you make through `G.youHeard` during the dash and requires the 360 px rustle. 8 of 8 pass.
- **Tests:** quick suite 28/28 on two full runs in a row. Audio: 49 clean sounds. `playtest.js` reported no errors. `perf.js` p95 is 1.1–1.4 ms from 800×600 to 2560×1440 @2x.
- With this, every depth from 2 to 8 has a mechanic of its own.

### Iteration 63: the "jumping Lurker", found and fixed
- **Cause:** at the end of `level.collide`, a body pushed into rock is put back at its last safe spot (`safeX`/`safeY`). In normal play that spot is one frame old. But when code teleports a body by setting `x`/`y` directly (tests, and in principle spawns or the finale), the safe spot is wherever the body was before. A body teleported next to a wall and nudged into the rock snapped back there: up to 1,800 px in one step. This explains the open question from iteration 62 and the earlier kelp flakiness.
- **Fix (`level.js`):** if the last safe spot is more than 120 px away, the body moves to the nearest open water instead (a spiral search out to 120 px).
- **New test `tools/collide.js`**, added to the suite. It drops an idle Lurker on every open spot of a 60 px grid at depths 2–5 (about 4,100 spots) and steps 0.05 s. It checks that no step moves it 150 px or more and that it never ends in rock. Against the old `level.js` it fails, with worst jumps of 1,739 and 1,801 px. With the fix it passes (worst 24 px on that run; tight crevices can still give 60–130 px).
- **`tools/kelp.js`:** the Lurker check is back. The test resets the safe spot when it teleports the Lurker, and requires both the 360 px rustle and the Lurker reacting. 10 of 10 pass.
- **Tests (shortened run, at the user's request to wrap up):** `collide`, `regress`, `kelp`, `murmur`, `bell`, `fallen` and `crystal` all pass, and `playtest.js` reported no errors. **The full quick suite and `perf.js` were not run this iteration.**
- The open question in the known-issues list is resolved.

### Iteration 64: black screen on a real Mac GPU (user report)
- **Symptom (user's screenshot, Chrome at localhost:8080):** the HUD showed, but the game canvas, minimap included, was pure black.
- **Cause:** the post-processing shaders used `precision mediump float`. On Macs, Chrome runs WebGL through ANGLE on Metal, which uses **16-bit floats** for mediump (max about 65,504). The film-grain hash computed `sin(dot(p, vec2(12.99, 78.23)))` with `p` in screen pixels: at about 860 px tall that exceeds 65,504, overflows to infinity, gives `sin(inf)` = NaN, and the pixel comes out black. The headless tests use a software renderer (32-bit floats), so they never showed it.
- **Fix (`post.js`):**
  1. The fragment shaders use `highp` where the GPU supports it (it falls back to mediump otherwise).
  2. The grain hash takes its input modulo a small range, so it stays finite even at 16-bit precision.
  3. **Self-check:** during play, the effect output is compared with the 2D frame at 25 points (one readback through a 5×5 probe canvas). If every point that is lit in the 2D frame is black in the effect output, the effect layer turns itself off and the plain 2D canvas shows. It runs up to 8 tries at the start, then never again.
- **Tests:**
  - A simulated black output (clearing the effect canvas) disables the layer and restores the 2D canvas. A normal run stays on and is verified on the first try.
  - `postfx.js` passes; screenshot reviewed (unchanged look).
  - `perf.js`: highp costs nothing measurable (post 0.15 ms average with the check off). The check's readbacks raise the post average to about 0.4–0.5 ms in the short perf window, a one-off at run start.
  - Not verified on a real Mac GPU in this iteration (done in iteration 65). The user needs to rebuild the Docker image (it copies the files at build time) and reload.

### Iteration 65: real stone, seen on a real GPU
- **Checked on real hardware at last:** new `tools/gpu.js` runs the game through ANGLE/Metal on the Mac's own GPU (Apple M1 Pro) instead of the software renderer. The effect layer renders and passes its self-check, so the iteration 64 black-screen fix is **now verified on a real Mac GPU** in Chrome.
- **What Retina screenshots showed:** walls were 28 px straight facets (boulders were octagons), lit walls ended in hard-cut dashes, the stone was countable pixels, some kelp floated in open water, plankton were squares, and the creature's tail was a stack of blocks.
- **One smooth contour (`level.js`):** the density field is upsampled 4× (Catmull-Rom, plus a little seeded noise for a weathered edge). The drawn wall, collision, `solidWorld` and the stone bake all read this one field. The tile grid used by pathing and sonar is unchanged.
- **Walls (`game.js`):** traced as continuous polylines, with brightness sampled per point, so light fades along the rock.
- **Stone (`rock.js`):** a tileable cracked-stone surface (two scales of tilted, lit facets with dark seams) painted onto the rock at draw time, tinted by the depth. The base bake is smoothly interpolated.
- **Also:** flora root on the true surface, plankton are round, the tail is one tapered ribbon.
- **New test `tools/contour.js`** (120 levels): the fine field agrees with the tile grid, the outline sits on the field, no stray specks, flora touch rock. It caught about one noise speck per level, which the tracer now erases.
- **Test runner:** `run-all.sh` runs 4 tests at a time and the timing-sensitive ones alone at the end; the full suite takes 3 min 39 s. Each test has a 3-minute cap. `closeguard.js` ends finished tests whose `browser.close()` never returns (it hung `prologue` here). `rock.js`'s warm-light check no longer depends on where the random level puts the player (it failed on the old build too).
- **Results:**
  - Full suite: 33/33 pass.
  - `reach.js`: 250 levels, 0 unreachable.
  - Real GPU, 1440×860@2x, a full-charge ping every 0.75 s: median 16.7 ms per frame at depths 1 and 8, old and new alike; script time 0.7–1.0 ms median for both. `perf.js` p95 0.9–1.1 ms up to 2560×1440@2x.
  - 25 blind bot runs: average depth 4.36, against 3.88 for the old build run alongside (historical range 3.9–4.3), so no clear balance change.

### Iteration 66: adaptations, mutations that change how you play
- **Why:** 12 of the 14 mutations only raised a number, so runs played alike. Replayability was a lowest-scored category.
- **Six new mutations:**
  - **Needle Rush:** dashing through a hunter (not the Warden) stuns it, returns the dash and scores +50.
  - **Shed Skin:** a dash leaves a glowing husk. Hunters break off and go to it, and ignore you for 1.6 s unless you touch them. 5 s cooldown.
  - **Listening Skin:** while hidden, a silent ping maps the area every 1.8 s. It also works while swimming in kelp.
  - **Shard Chorus:** each shard sends a wide silent ping and refills the dash.
  - **Seed Burst:** a dying flare stuns hunters within 190 px. Shades eat flares, so a flare is now a trap for them.
  - **Last Cry:** a wound that doesn't kill you stuns every hunter within 260 px.
- **Silent pings** make no noise and don't ring crystals or wake murmur pockets.
- **Offers:** these six plus Twin Echo and Glass Choir are "adaptations". Every choice includes at least one while any are left, on a gold card with a tag. Daily dives stay seeded, but today's offers differ from the previous build's.
- **New test `tools/adapt.js`**, in the suite: offers, and each effect in the running simulation, with control runs that lack the mutation. `bot.js` accepts `with=id,id` to compare builds.
- **Balance** (30 blind flare-using bot runs each, starting with one adaptation): control 4.03 and 4.13 average depth; Needle 4.13, Chorus 4.13, Seed 4.17, Listen 4.30, Cry 4.30, Skin 4.73. Nothing dominates. The bot doesn't aim dashes at hunters or bait Shades, so Needle Rush and Seed Burst are probably worth more to a person than this shows.
- **Results:** full suite 34/34 pass. Screenshots `201`–`203` reviewed.

### Iteration 67: Songs and Gifts, a reason for the next dive
- **Why:** depth and score were the only aims, and nothing carried over except cosmetic forms. Replayability was a lowest-scored category.
- **Songs** (`js/songs.js`): 15 goals, three active at a time, each counted within one dive. Each one asks for a different way to play: few pings, no flares, stunning hunters, ringing crystals, no wounds. They show on the depth-1 title card, in pause, and on the end screens; finishing one plays its own chime.
- **Gifts:** finished songs unlock a starting bonus, one per dive: Warm Ember (2 songs), Old Shell (5), Keen Sense (8), Inheritance (12: choose an adaptation before depth 1). Daily Dives ignore gifts so scores stay comparable.
- **End screens:** two columns on desktop. Screenshots showed the songs pushing "Dive again" below the fold on laptops. Every long panel now has a solid action bar that is always in view, which also fixed rows showing around the Back button in the codex and how-to.
- **Menu:** the four secondary buttons pair up, so Songs added no height.
- **Tests:** new `tools/songs.js` (in the suite) covers counting, saving, gifts, screens at three sizes. `chargehum.js` failed while the Mac's sound output was asleep, on the previous commit too: Chrome's audio clock was frozen. It now uses Chrome's silent output.
- **Sleeping Mac:** the machine slept mid-suite, which failed `prologue.js` (fixed 11 s wait) and `audio.js` (page timeout). The first now waits for the game state; the second renders four sounds at a time with no inner timeout. Both pass. Gift strength was compared with bots in iteration 68.

### Iteration 68: depths with goals of their own
- **Why:** every depth asked for the same thing (take shards, reach the Rift). This was the cap on gameplay enjoyment.
- **Three Voices** (`js/goals.js`): ping beside each of three stones, then stay in its ring for 5 s while its song calls hunters. Its last note stuns what came. Leaving the ring lets the song drain away.
- **The Drowned Star:** find it, then carry it to the sealed Rift. It slows you, lights the cave, chimes, and stops you hiding. A dash or a wound shakes it loose.
- **Where:** depths 3, 5 and 7 alternate the two, starting with either; Endless depths draw from all three kinds. Daily Dives give everyone the same ones. Shards on these depths are optional (score, and the full-clear heal).
- **Balance:** bots that reached depth 3 died there 28% of the time (12 of 43), against 35% (29 of 83) before. Average depth 3.85 against 3.87. Depths 3 and 5 have one Lurker fewer on goal depths, because the goal calls hunters itself.
- **Discarded data:** the first bot batches showed far more deaths, but the bot held its ping charge forever beside a sleeping stone. Those numbers were thrown away and the bot fixed.
- **Fixed on the way:** a stone behind a ledge could not be woken; the Rift arrow hid behind the depth label.
- **Gifts, checked with 30 bot runs each:** none 3.87, extra flare 3.97, extra health 4.07, Keen Sense 3.73. None breaks the balance. Inheritance not measured.
- **Tests:** new `tools/goals.js` in the suite. `closeguard.js` drops Playwright's 30 s limits, which kept counting while the Mac slept; the suite's 3-minute cap per test stays.
- **Level check:** `reach.js` now checks shards on every depth, plus the stones and the star: 250 levels, 0 that can't be completed.

### Iteration 69: a theme that assembles as you play
- **Why:** audio was the lowest score. The music was a drone with random bells: no tune, and it did not know how the dive was going.
- **The score** (`js/audio.js`): one theme on a 64-step loop, in each depth's own key, scale and tempo. Early in a depth you hear three notes over a pad. Progress (shards, stones or the star) adds more of the tune and a bass, then a harp. An open Rift brings the whole theme in harmony, answered an octave up.
- **When hunted** the tune stops and a pulse takes over, leaning on the semitone above the root. Death fades it out. The menu plays the theme with its bass. Stray bells remain, at a third of their old rate.
- **Levels, measured by frequency band:** in its own range (350 Hz to 1 kHz) the tune stands 7 to 11 dB above the drone. The first mix was too timid in the bass and harp and its chase pulse jumped 9 dB in the lows; both were rebalanced.
- **Test:** new `tools/score.js` in the suite: layers per state, every note in key at all 8 depths, no clipping, an even beat, and the live wiring. `node score.js wav <dir>` writes each state as a .wav to judge by ear.
- **Bugs from iteration 68, found by the suite:** the stones' and star's noise ignored the great bell, which is meant to drown every sound; and about 1 stone in 600 landed beside the Rift. Both fixed and checked over 600 placements.

### Iteration 70: plants and bones with a body
- **Problem, from close-ups at 2x:** plants were 1.2 px line drawings, and bone fields were near-white outlines that bloom turned into one bright smear.
- **Plants** are now filled in three tones (dark body, lit side, bright rim): ribbon kelp with ruffled edges, thick forked coral with bright polyps, glowcaps with domed bells. They lean out from the rock they grow on. Coral shapes are baked once.
- **Bone fields** are ivory, well below white, with a dark edge between overlapping bones. Each has a standing ribcage and a skull beside it.
- **Kelp beds** have long rising fronds; the front half stays see-through so you can find yourself.
- **Fixed:** bones and stalks used the height of the bed's centre, so on slopes they hung in open water or were buried. Each now rests on the rock under it, stalks stop short of a roof, and ledges too small for a field are rejected.
- **Gameplay change:** the zone where bones rattle now follows the slope instead of being a flat box, so it matches what you see.
- **Tests:** `bones.js` and `kelp.js` check over 8 levels each that everything touches rock. About 0.8% still miss, on very steep slopes (limit 2%). Frame p95 about 1 ms, unchanged. Full suite 37/37.

### Iteration 71: eight places, not one cave in eight colours
- **Problem:** a contact sheet of whole levels showed every depth used the same generator: one Swiss-cheese cave, only larger.
- **New `js/shapes.js`:** each depth has its own plan. 1 long flat ledges; 2 tall narrow galleries; 3 great halls joined by tunnels; 4 rolling terraces; 5 a stack of sealed chambers with doors, some burst together; 6 jaws lined with fangs; 7 a nave with piers and round arches; 8 rings around a hollow, with the Rift in the middle. Map proportions differ too (the Vaults and the Heart are square). Endless repeats plans 5–8, matching the mechanic it borrows.
- **Balance, by bots.** The first version made depth 3 a spike (24 of 41 died there, 59%, against 28% before), so its tunnels were widened, loops added and the map enlarged: 30%. The first Heart had four narrow rings and 0 of 30 wins, so it now has three wide ones with three gaps each: 6 of 60 wins, old caves 5 of 60. Full dives: average depth 4.03 over 96 runs (old 3.85 over 48).
- Starting at a depth without upgrades, bots cleared (new / old, of 30): depth 5 7 / 10, depth 6 11 / 6, depth 7 10 / 3. So 6 and 7 look easier than before. Watch this.
- **Old bug fixed:** about 1 Singing Crystal in 60 sat where no ping could reach it, so it never sang. Now 0 of 900.
- **Kelp** roots only in solid ground, not the lip of a ledge: 0 of 2,425 stalks loose.
- **Tests:** new `shapes.js`; `bot.js` takes `from=N`; `closeguard.js` names the step a stalled test is stuck on. That exposed Chrome occasionally emptying the whole localStorage of a test profile on reload (`songs.js` now reports it and retries). 144 write-and-reload tries, 72 of them in normal profiles over file and http, lost nothing. Full suite 38/38.

### Iteration 72: Endless folds two places into one
- **Problem:** every Endless depth was black with a random tint, its backdrop didn't match its cave, and only the last four mechanics ever appeared.
- **Now** each is a cross: the cave, backdrop and sound of one place (home), the light and inhabitants of another (guest), and a name to match, such as The Overgrown Cathedral or The Tolling Catacombs. 42 crosses. A run sees all eight homes before any repeats, and neighbouring depths never share a guest. Daily Dives give everyone the same ones. The twists still apply on top. See `endlessBlend()` in `js/game.js`.
- Fallen lights outside depth 8 no longer claim to wake the Warden, who isn't there.
- **Depths 6 and 7, checked:** 60 bots each, no upgrades, new caves / old: depth 6 17 / 16 cleared, depth 7 19 / 8. Left as is: in full dives most bots still die at 5 and 6, and the old depth 7 was a wall.
- **Endless difficulty** (24 bots from depth 9, five upgrades): average depth 9.58, old 9.38.
- **Tests:** new `endless.js` (every cross holds its guest). `bell`, `fallen`, `kelp` and `murmur` assumed fixed Endless mechanics, two of them passing only by luck; they now pin the cross. `run-all.sh` prints each test's time. Full suite 39/39.
- **Testing note:** the Mac's maintenance sleep pauses long runs. Wrap them in `caffeinate -s`.

### Iteration 73: the creature shows what it feels
- **Problem:** it had one pose. Fins flapped faster with speed; hiding, charging, being hunted and being hurt all looked alike, and its own glow bleached out the face.
- **New `js/creature.js`:** eased pose values drawn as body, two pairs of fins, feelers and a face. Hiding folds the fins and half-closes the eyes. A charge swells it and lights its throat, and the release kicks it back. Hunted, it trembles and stares at the hunter. A shard brings a wriggle and a smile, a wound a wince, and the last hit point a crack that stays until mended. It also blinks, looks at nearby known shards, and bows into turns.
- **Fair:** the eyes never point at a hunter you couldn't see yourself. It does look frightened, as the music already does.
- **Safe:** it only reads the game. A test plays the same dive with and without it and gets identical positions, health and score.
- Body and glow are darker, so bloom leaves the face readable. All six forms checked.
- **Tests:** new `creature.js` (20 checks). `camera.js` failed on random caves where the dash met a wall; it now picks a clear lane. The suite starts its longest tests first and takes about 4 minutes. 39 of 40 passed in one run; the last, `camera`, passed 5 of 5 after that fix.

### Iteration 74: light that keeps its colour
- **Problem:** the brightest moments burnt to white. A ringing crystal vanished inside its own glow, and a flare turned the rock beside it into a flat white patch.
- **Post-processing:** highlights roll off by their strongest channel, so blue stays blue and amber stays amber. Each channel used to clip on its own, which ends in white.
- **Crystals** are solid cut gems with a shaded and a lit face, drawn in front of their glow.
- **Light on stone:** rays stop at the rock face you see (`surfaceDist()`), not at the 28 px tile, and light is gathered in a small buffer that scales up softly, so it sinks into the stone and fades. Flares are amber with a small hot heart.
- **Measured** (burnt pixels in a 200 px square, same scene, old / new): ringing crystal about 840 / 0, flare about 610 / 90. Frame p95 1.2–1.4 ms.
- **Tests:** new `light.js`, in a fixed scene (random caves made it unreliable). Full suite 41/41; flare colours were tuned after that run, and the light, rock, crystal, contour, post and GPU tests were rerun and pass.

### Iteration 75: Dive always starts (player bug report)
- **Report:** clicking Dive did nothing. **Cause:** the Docker server gave browsers no caching rule, so they guessed. After a rebuild they mixed old scripts with the new `game.js`, which called functions the old files lacked (`lv.leanAt is not a function`). Reproduced by serving an older commit, then the new one, at the same address.
- **Fix:** the server now sends `Cache-Control: no-cache` (`docker/nginx.conf`), and the Docker build stamps every script and stylesheet link with a hash of the files, so versions can't mix.
- **Safety net:** if the game fails to start, it says so and offers **Repair and reload**, which refetches every file. Progress is kept.
- **Limit:** a page cached before this fix can still appear until it is refreshed once. Tested: one ordinary refresh is enough.
- **`tools/stale.js`** covers failure, repair and kept progress. Suite: 42/42.

### Iteration 76: a chart worth reading
- **Problem:** the corner map was blocky tiles, mostly empty (it always framed the whole level), painted into the game world so the post effects blurred it, and it covered part of the play area.
- **New `js/chart.js`:** one smooth drawing of the heard cave, traced from the same outline the game draws. Used by the corner map, the full chart and the end screens. Newly heard stretches are added once to a bitmap: about 0.01 ms a frame.
- **Corner map:** a HUD panel that follows you, holds known targets at its edge, and fades to 22% when you, a known target or a *visible* creature is behind it. Unseen creatures never fade it, so it gives nothing away.
- **Full chart:** M / Tab, Back on a gamepad, or tap the corner map. Framed on what you know. The sea keeps moving, and a hit or pause closes it.
- **Changed control:** M used to hide the corner map. That is now only the "Corner map" setting.
- **Touch:** the pause button no longer sits on the score.
- **`tools/chart.js`** covers all of this, including that only heard rock is drawn. Suite: 43/43.

### Iteration 77: hunters you can read
- **Problem:** a pose sheet showed five of nine Lurker states drawn as the same goldfish, an Eel with no head, and a Shade that changed only while winding up.
- **New `js/hunters.js`:** Lurker, Eel and Shade redrawn with real anatomy and posed from their mood.
  - **Lurker:** underslung jaw, uneven needle teeth, a slit eye that follows its target and a fin that rises with its temper. It rears back to strike, stretches in the lunge, sags afterwards, and goes limp with its lure out when stunned. It rolls over when it turns instead of snapping.
  - **Eel:** a wedge head that splits to bite, fins along its whole length, and a real coil with a rattling tail.
  - **Shade:** false eyes open on its wings as it rears, wings sweep back in the swoop, horns reach for flares.
- **Rules unchanged:** drawing only reads the game. One side effect fixed: drawing a coiled Eel used to shake its real body, which is what hurts you. The part that hurts is now drawn exactly where it is.
- **`tools/hunters.js`:** all moods differ, tells are 95% shown within 0.2 s, drawing changes nothing, unheard hunters stay hidden, 0.08 ms for three.
- **Test fixed:** `rock` failed about half the time on the previous version too, because it used a random cave. It now uses three fixed caves with the same limit.
- Suite: 43/44 in one run (`rock`), then `rock` 6/6 after the fix.

### Iteration 78: one clean interface (player request)
- **Problem:** two older stylesheets were stacked on each other, with many text sizes, faint text, corner brackets, glows and capitals. How to play was a wall of text, upgrade levels were unexplained circles, and on phones the depth title, goal, tip and hints covered each other.
- **One system:** `style.css` rewritten around a small set of colours, five text sizes (12px minimum), and shared parts. Every screen is now a header, a body that scrolls and a fixed row of actions, with one solid main button.
- **Clearer words:** sentence case throughout, "Level 2 of 3" on upgrades, How to play as four steps and a controls table, settings grouped with visible explanations, locked codex cards showing only how to find them.
- **Phones:** two-column menu when held sideways. One message at a time at the start of a depth: name and goal, then the tip as a hint. The song list is left off that card on phones (it is on the Songs and end screens). Hints name the touch buttons instead of keys.
- **Focus ring** now shows only when steering with keys or a gamepad.
- **Rules unchanged:** no numbers, enemies or controls were touched.
- **`tools/layout.js`:** 13 looks at 7 screen sizes; fails on tiny, clipped or overlapping text, buttons too small to hit, or anything over the creature. `codex`, `goals` and `songs` checks updated for new wording and icons.
- **Test fixed:** `creature` could fail when a shard happened to lie beside the creature in a random cave, because it rightly looked at the shard. That step now has no shards.
- Suite: 44/45 in one run (`creature`), then `creature` 10/10 after the fix.

### Iteration 79: the Warden and the Drifter
- **Problem:** the last two creatures without real poses. The final boss had one face and a small jaw change; the Drifter was a stiff dome that never leaned into its own motion.
- **Warden:** a leviathan skeleton with two jaws that part around a burning throat, flippers that row, ribs lit from inside by its ember, and torn skin along the tail. It cruises with ribs open, lays them back to hunt, opens its maw when you are close ahead, dims after a bite, swells when it moans, and goes dark when you take the Heartstone.
- **Drifter:** leans into its stroke, squeezes fast and refills slowly, with threads that trail behind. Its threads spread and spark when you are within about 125 px, because touching it hurts.
- **Rules unchanged:** movement, hearing and hit areas are untouched. An unheard Warden still shows only its eyes.
- **Cost:** Warden 0.1 ms, 25 Drifters 0.4 ms a frame (canvas calls, not GPU time).
- **`tools/hunters.js`** now covers both. Suite: 45/45 in one run.

### Iteration 80: a clearer picture (player request: "it sees little bit blur")
- **Causes:** strong bloom smeared every bright edge; stone was drawn at half resolution or less and stretched; heard places faded almost to black; HUD text was small, pale and see-through.
- **Light:** bloom about halved and only from brighter things; less vignette, grain and backdrop; a smaller halo round the creature so its face reads.
- **Stone:** drawn at the canvas's own resolution, with finer cracks and a more detailed bake. Wall lines are lighter and thicker.
- **Memory:** heard walls and known shards stay easier to see. This may make the game slightly easier for people; bots don't look at the picture, so they can't measure it. High contrast was raised too, so it stays stronger than the default.
- **HUD:** larger, brighter text on more solid panels (`--f-hud`, `--f-key`); small screens keep the old size. The Rift label is bigger and sits clear of the key hints.
- **Cost (M1 Pro, 1512x860 at 2x):** about 1 to 2 ms more per frame, still 60 fps. Baking the stone adds roughly 50 ms at the start of a depth. Slower machines and phones not measured.
- Suite: 45/45 in one run.

## Quality scorecard
Scored 1–10 from screenshots, tests and measurements. 10 means exceptional next to commercial games, not "works". "Cap" says what holds the score down.

| Category | Latest (it. 79, 2026-12-28) | Evidence and cap |
|---|---|---|
| Graphics | 8.5 (was 8) | Solid rock, plants, bones and crystals, and light that keeps its colour and fades into stone. Every creature has real anatomy. |
| Gameplay enjoyment | 7 (was 6.5) | A mechanic per depth and three kinds of goal, balanced with bots. Never tested with people. |
| Controls | 7 | Keyboard, mouse, pad and touch pass their tests. Feel not judged by a person. |
| UI/UX | 8.5 (was 8) | One visual system on every screen, checked for overlaps and clipping at seven sizes. Not yet judged by players or on a real phone. |
| Animation | 8.5 (was 8) | The player and every creature show their mood in distinct, eased poses. Not yet judged by a person. |
| Audio | 6.5 (was 6) | A written theme that follows the dive, and 51 sounds measured clean. None of it heard by a person, which caps the score. |
| Level design | 8 (was 7) | Every depth has its own architecture, recognisable from its outline. Not yet judged by a person. |
| Performance | 9 | Steady 60 fps on an M1 Pro at Retina. No low-end machine tested. |
| Stability | 8.5 | Suite and fuzz clean. |
| Replayability | 7.5 (was 7) | 42 Endless crosses, eight cave plans, 15 songs with 4 gifts, daily, forms, Endless twists, 8 adaptations. Song difficulty not tested with people; nothing new after song 15. |
| Test coverage | 8.5 | 45 checks, bots and a real-GPU run. No mobile hardware. |

**Weakest:** audio (6.5, needs a listener), then gameplay enjoyment and controls (7). **Next objective:** the start of each depth, where the title and goals lie over the action for several seconds while hunters are already moving.

## Known issues / next ideas (kept current)
- Under load, Chrome sometimes empties a throwaway test profile's localStorage on reload. Never seen in a normal profile.
- Bots snag on corners in the Pressure Vaults (3 of 30 runs). `reach.js` shows the player's body fits everywhere it needs to.
**Known issues**
1. **Audio has only been measured, not heard.** `tools/audio.js` checks levels, silence, clipping and NaN, but the character and feel of the sounds have not been judged by ear.
2. **Difficulty for humans is an estimate.** A Gentle mode now exists for newcomers. The blind bot averages about depth 3.9–4.3 with rare wins, and the all-knowing bot about depth 7. Real players use flares, currents and stealth better than the bots, but this hasn't been tested with people.
3. Lurkers cause about 70% of damage. Iteration 33 measured this with a fairer bot over 80 runs: Lurker 70%, Shade 14%, eel 10%, drifter 5%. Bots rarely get past depth 4, so they see few Shades. This is kept on purpose for now, since the Lurker is the signature hunter. Revisit with human playtests.
5. Touch controls are verified with emulated touch only, not yet on a real phone or tablet.
7. **Depth-start stall:** mostly a one-off cold start (see iteration 51). Warm depth changes drop at most one frame, inside the descent fade.
6. In headless test runs Chrome logs "AudioContext encountered an error" (no audio device). This comes from the test environment, not the game.

**Next ideas**
- Camera: slow cinematic drift and parallax on the menu.
- Gameplay: biome mechanics now cover depths 2–8. They are now taught on the title card (iteration 60). Depth 7 has great bells (iteration 61) and depth 8 fallen lights (iteration 62). Endless depths cross two of them (iteration 72).
