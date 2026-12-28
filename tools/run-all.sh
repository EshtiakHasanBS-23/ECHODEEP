#!/bin/bash
# Runs the whole ECHODEEP test suite and prints a PASS/FAIL line per test.
# Usage:  cd tools && ./run-all.sh        (add "quick" to skip the slow bot/fuzz runs)
#
# Tests run JOBS at a time (default 4; JOBS=1 for one by one). The few that judge timing run
# alone at the end, so a busy machine can't fail them.
#
# A test PASSES only if ALL of these hold:
#   - the node process exits 0
#   - no "PAGEERROR" and no "ERRORS ..." / "ERRORS: ..." line other than "none"
#   - every required pattern (each extra argument) matches the output
cd "$(dirname "$0")"
JOBS=${JOBS:-4}
export NODE_OPTIONS="--require ./closeguard.js"
RES=$(mktemp -d)
n=0
check() { # queue a check in the background, at most JOBS at once
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do sleep 0.2; done
  n=$((n + 1)); run_check "$@" > "$RES/$(printf %03d $n)" 2>&1 &
}
run_check() { # name, command, pattern1 [pattern2 ...]
  local name="$1" cmd="$2"; shift 2
  local out code ok=1 why="" t0=$SECONDS
  # 3 min cap: a hung browser fails that one test instead of stalling the suite
  out=$(perl -e 'alarm shift; exec @ARGV' 180 bash -c "$cmd" 2>&1); code=$?
  [ $code -ne 0 ] && { ok=0; why="exit code $code"; }
  echo "$out" | grep -q "PAGEERROR" && { ok=0; why="page error"; }
  echo "$out" | grep -E "^ERRORS:? " | grep -vqE "^ERRORS:? none$" && { ok=0; why="errors reported"; }
  # headless Chrome has no audio device; that one message is environmental, not a game error
  for pat in "$@"; do echo "$out" | grep -qE "$pat" || { ok=0; why="missing: $pat"; }; done
  if [ $ok = 1 ]; then echo "PASS  $name  $((SECONDS - t0))s"; else echo "FAIL  $name ($why)  $((SECONDS - t0))s"; echo "$out" | tail -6 | sed 's/^/      /'; fi
}
# the longest first, so none of them starts last and leaves the others idle
if [ "$1" != "quick" ]; then
  check fuzz    "node fuzz.js 60"   "violations 0 \[\]"
  check bot     "node bot.js 10 blind" "avg depth" "ERRORS: none"
fi
check score     "node score.js"     "ALL PASS: true"
check goals     "node goals.js"     "ALL PASS: true"
check songs     "node songs.js"     "ALL PASS: true"
check audio     "node audio.js | grep -vE 'SILENT|NaN|CLIP|ERR' | grep -c peak" "^51$"
check touch     "node touch.js"     "ALL PASS: true" "desktop hides touch layer: true"
check finale    "node finale.js"    "state win" "endless depth \[ 'play', 9"
check daily     "node daily.js"     "daily deterministic: true" "normal runs differ: true"
check forms     "node forms.js"     "locked: heart,void" "persisted: orchid" "unlock text: New form unlocked: Heartsong"
check prologue  "node prologue.js"  "PASS: true"
check shade     "node shade.js"     "ALL PASS: true"
check codex     "node codex.js"     "PASS: true"
check reach     "node reach.js 25"  "unreachable 0$"
check mutators  "node mutators.js"  "ALL PASS: true"
check crystal   "node crystal.js"   "ALL PASS: true"
check postfx    "node postfx.js"    "ALL PASS: true"
check juice     "node juice.js"     "ALL PASS: true"
check vent      "node vent.js"      "ALL PASS: true"
check bones     "node bones.js"     "ALL PASS: true"
check kelp      "node kelp.js"      "ALL PASS: true"
check murmur    "node murmur.js"    "ALL PASS: true"
check bell      "node bell.js"      "ALL PASS: true"
check fallen    "node fallen.js"    "ALL PASS: true"
check contour   "node contour.js"   "ALL PASS: true"
check shapes    "node shapes.js"    "ALL PASS: true"
check endless   "node endless.js"   "ALL PASS: true"
check creature  "node creature.js"  "ALL PASS: true"
check light     "node light.js"     "ALL PASS: true"
check chart     "node chart.js"     "ALL PASS: true"
check layout    "node layout.js"    "ALL PASS: true"
check hunters   "node hunters.js"   "ALL PASS: true"
check stale     "node stale.js"     "ALL PASS: true"
check collide   "node collide.js"   "ALL PASS: true"
check adapt     "node adapt.js"     "ALL PASS: true"
check biomes    "node audio.js mix | grep BIOMES" "descending true endless ok true"
check mix       "node audio.js mix | grep MIX" "muffle ok true dread ok true"
wait
# timing-sensitive: one at a time, on a quiet machine
JOBS=1
# playtest's only expected "error" is headless audio; strip it before judging
check playtest  "node playtest.js | sed 's/^ERRORS: The AudioContext.*/ERRORS: none/' | grep -v '^The AudioContext'" "menu fps" "game fps" "after retry .*\"state\":\"play\",\"hp\":3"
check descend   "node descend.js"   "ALL PASS: true"
check regress   "node regress.js"   "ALL PASS: true"
check gamepad   "node gamepad.js"   "moved right by [1-9][0-9]+" "pings 0 -> 1" "after start: pause" "after B: play"
check rock      "node rock.js"      "ALL PASS: true"
check camera    "node camera.js"    "ALL PASS: true"
check chargehum "node chargehum.js" "ALL PASS: true"
check gpu       "node gpu.js"       "ALL PASS: true"
wait
cat "$RES"/*
if grep -q "^FAIL" "$RES"/*; then fail=1; else fail=0; fi
rm -r "$RES"
[ $fail = 0 ] && echo "ALL TESTS PASSED" || echo "SOME TESTS FAILED"
exit $fail
