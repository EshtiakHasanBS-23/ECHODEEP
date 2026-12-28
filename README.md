# ECHODEEP: a descent by sound

You are a tiny bioluminescent creature at the bottom of a pitch-black ocean trench, and you are blind. Each **sonar ping** sends a wave that wraps around the cave walls and lights up rock, crystals and predators for a few seconds. Every ping also makes noise, and the things down here hunt by sound.

## How to launch

No install and no build step. Open **`index.html`** in Chrome, Edge, Firefox or Safari by double-clicking it.

If your browser blocks local files, run a local server from this folder instead:

```
python3 -m http.server 8000     # then open http://localhost:8000
```

### With Docker

```
docker compose up -d --build     # then open http://localhost:8080
docker compose down              # stop it
```

After pulling or changing the game, run the first command again: the image holds a copy of the files from when it was built. If a browser tab still shows the old version, refresh it once.

This builds a small nginx image (about 76 MB) that serves only the game files; tests and screenshots are left out. To use a different port, change `8080` in `docker-compose.yml`.

Headphones help: sounds are panned left and right, so you can hear where the Rift, the shards and the hunters are.

## Controls

| Key | Action |
|---|---|
| WASD / Arrows | Swim |
| Space / Left click | Ping (tap for a small ping, **hold** to charge a big one) |
| Shift | Dash (brief invulnerability, slightly noisy) |
| F / Right click | Throw a flare toward the cursor (lights the area, lures hunters) |
| M / Tab | Open or close the full chart of this depth (shows only walls you have revealed). The small corner map can be turned off in Settings |
| Esc / P | Pause |
| 1 / 2 / 3 | Pick a mutation between depths |
| Gamepad | Stick: swim · A: ping · B/RB: dash · X/LB: flare · Start: pause |
| Touch | Drag anywhere on the left half to swim · PING (hold to charge) · DASH · ✦ flare · ❚❚ pause |

## How to play

- **Stand still** for half a second and your glow dims (a dotted ring shows you're *hidden*). Shades can't see you, and Lurkers have to come closer to sense you.
- Collect enough **◆ Echo Shards** to open the **Rift**, then swim into it to go one depth deeper.
- Each depth lets you pick one of three **mutations** (roguelite upgrades).
- At least one of the three is an **adaptation** (gold card), which changes how you play: dash through hunters to stun them, shed a glowing skin as a decoy, map the cave in silence while you hide, and more.
- Creatures and places you discover are recorded in the **Codex** (main menu), with lore.
- Every hunter gives a **tell** before it strikes (a red lure and aim line, a rattle, a hiss). Dash aside or freeze.
- Reach **The Hollow Heart** at depth 8 (6,200 m) to win. You can then keep going in Endless mode, where every depth crosses two places (*The Overgrown Cathedral*, *The Tolling Catacombs*) and has its own twist: swarms, eclipses, riptides, *The Hush* (hunters hear half as far but move faster) or *Lantern Sea* (the rock glows, but you can never hide). From Endless depth 5, two twists stack.
- **Currents** (streams of glowing silt) always flow toward the Rift. Riding one is fast, but fast movement wakes eels.
- **Lurkers** (anglerfish) swim toward any sound they hear. Their lure glows like a shard. A **fully charged** ping at close range stuns them.
- **Drifters** (jellyfish) glow softly and sting if you touch them.
- **Eels** show only their eyes. Move fast near one and it rattles. Stop moving and it loses you; keep moving and it strikes.
- **Shades** (from depth 4) are living darkness that hunt light, not sound. Stand still and your glow dims, and they lose you. They also eat flares.
- **Singing Crystals** (from depth 2) ring when a ping touches them. They send out their own echo, glow for a while, and every hunter in earshot goes to investigate the *crystal*. Use them as lanterns or decoys, but they're loud.
- **The Warden** is a blind leviathan at the final depth. It swims through rock and hunts by sound, so follow its rumble to know where it is.

### Depth goals
- Most depths: gather enough **shards** to open the Rift.
- **Three Voices**: ping beside each stone, then stay in its ring until its song ends. Hunters will hear.
- **The Drowned Star**: find the star and carry it to the Rift. It is heavy, bright and noisy; dashing or getting hurt drops it.

### Replay
- **Songs**: 15 goals, three at a time, each finished within a single dive.
- **Gifts**: finished songs unlock a starting bonus. Pick one on the Songs screen; Daily Dives don't use them.
- **Daily Dive**: one seeded trench per day, the same for everyone, with its own best score.
- **Forms**: six creature colors unlocked by depth milestones and by winning. Pick them on the main menu.
- The menu shows your last dives and what ended them. The end screen shows a map of the cave you charted.

## Tech

Plain HTML5 Canvas and JavaScript. There is no engine and there are no asset files. Everything is generated at runtime:
- Caves are generated procedurally: cellular automata, a guaranteed winding route, and outlines traced as smooth curves from an upsampled density field.
- Sonar works by raycasting through the cave grid, so each wavefront follows the shape of the cave.
- Each depth has its own distant landscape (kelp forests, ribcages, cathedral arches, a beating heart). It's painted procedurally behind the cave with parallax and flares into view when you ping.
- All audio is synthesized with Web Audio: the pings with echo tails, a theme that builds as you progress through a depth and drops to a pulse when you are hunted, the creature sounds, and a heartbeat that kicks in as tension rises.

## Testing

Run everything with one command: `cd tools && npm install && ./run-all.sh` (or `./run-all.sh quick`).

`tools/playtest.js` drives the real game in headless Chrome through Playwright. Further tests: `bot.js` (balance runs; add `flares` to let the bot use flares), `finale.js` (ending and win screen), `daily.js` (daily-seed determinism), `gamepad.js` (mocked controller), `forms.js` (unlockable colors), `perf.js` (resolution/Retina performance sweep), `fuzz.js [seconds]` (random-input stress test with invariant checks), `regress.js` (regression checks for review fixes), `audio.js` (renders every sound offline and reports levels), `prologue.js` (first-dive story intro), `shade.js` (light-hunting predator behavior), `touch.js` (on-screen touch controls), `codex.js` (bestiary unlocks), `depths.js` (screenshots of every depth at rest and mid-ping, for visual review), `crystal.js` (Singing Crystals ring, echo, lure hunters, cool down), `mutators.js` (Endless twists, stacking and daily determinism), `reach.js` (builds hundreds of levels and checks that the player's actual body, not just the tile grid, can reach the Rift and enough shards).

The main play-test goes through the menus, swims, pings, throws a flare, dashes, pauses, collects shards, descends, picks an upgrade, dies and retries. It saves screenshots to `tools/shots/` and prints any page errors. `run-all.sh` treats those as failures.

The tests drive the installed **Google Chrome** through Playwright (`channel: 'chrome'`), so Chrome must be installed.

```
cd tools && npm install && node playtest.js
```

`gpu.js` runs the game on the machine's real GPU (Metal on a Mac) and checks that the effect layer isn't black. `adapt.js` checks every adaptation. `songs.js` checks the songs, the gifts and their screens. `goals.js` plays both special depth goals. `score.js` checks the music, and `node score.js wav <dir>` writes it to .wav files. `contour.js` checks that the smooth cave outline agrees with collision and pathing. `run-all.sh` runs 4 tests at a time (set `JOBS=1` for one by one).

## Accessibility
- Settings include Gentle difficulty, a screen-shake toggle, tutorial hints, the echo map, **Visual effects** (GPU bloom, ping refraction and color grading, with a plain 2D fallback) and **High contrast**: remembered walls stay brighter, wall lines are thicker, and known shards and the Rift are clearer.
- Supported inputs: keyboard, mouse, gamepad and touch.

## Known issues
- Sound levels have been measured (see `tools/audio.js`) but not yet judged by ear.
- Difficulty is tuned with automated bots, so humans may find it harder or easier. Expect to die a few times before reaching the Hollow Heart. If it feels too hard, switch **Settings → Difficulty → Gentle** (5 shell, a heal each depth, slower hunters).
- Touch controls are verified with emulated touch in Chrome, not yet on a real phone or tablet.

Full development history and backlog: `DEVLOG.md`.
