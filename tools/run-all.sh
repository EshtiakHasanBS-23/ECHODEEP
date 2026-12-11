#!/bin/bash
# Runs the whole ECHODEEP test suite and prints a PASS/FAIL line per test.
# Usage:  cd tools && ./run-all.sh        (add "quick" to skip the slow bot/fuzz runs)
#
# A test PASSES only if ALL of these hold:
#   - the node process exits 0
#   - no "PAGEERROR" and no "ERRORS ..." / "ERRORS: ..." line other than "none"
#   - every required pattern (each extra argument) matches the output
cd "$(dirname "$0")"
fail=0
check() { # name, command, pattern1 [pattern2 ...]
  local name="$1" cmd="$2"; shift 2
  local out code ok=1 why=""
  out=$(eval "$cmd" 2>&1); code=$?
  [ $code -ne 0 ] && { ok=0; why="exit code $code"; }
  echo "$out" | grep -q "PAGEERROR" && { ok=0; why="page error"; }
  echo "$out" | grep -E "^ERRORS:? " | grep -vqE "^ERRORS:? none$" && { ok=0; why="errors reported"; }
  # headless Chrome has no audio device; that one message is environmental, not a game error
  for pat in "$@"; do echo "$out" | grep -qE "$pat" || { ok=0; why="missing: $pat"; }; done
  if [ $ok = 1 ]; then echo "PASS  $name"; else echo "FAIL  $name ($why)"; echo "$out" | tail -6 | sed 's/^/      /'; fail=1; fi
}
# playtest's only expected "error" is headless audio; strip it before judging
check playtest  "node playtest.js | sed 's/^ERRORS: The AudioContext.*/ERRORS: none/' | grep -v '^The AudioContext'" "menu fps" "game fps" "after retry .*\"state\":\"play\",\"hp\":3"
check regress   "node regress.js"   "ALL PASS: true"
check gamepad   "node gamepad.js"   "moved right by [1-9][0-9]+" "pings 0 -> 1" "after start: pause" "after B: play"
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
check rock      "node rock.js"      "ALL PASS: true"
check juice     "node juice.js"     "ALL PASS: true"
check camera    "node camera.js"    "ALL PASS: true"
check chargehum "node chargehum.js" "ALL PASS: true"
check vent      "node vent.js"      "ALL PASS: true"
check bones     "node bones.js"     "ALL PASS: true"
check kelp      "node kelp.js"      "ALL PASS: true"
check murmur    "node murmur.js"    "ALL PASS: true"
check bell      "node bell.js"      "ALL PASS: true"
check fallen    "node fallen.js"    "ALL PASS: true"
check collide   "node collide.js"   "ALL PASS: true"
check descend   "node descend.js"   "ALL PASS: true"
check audio     "node audio.js | grep -vE 'SILENT|NaN|CLIP|ERR' | grep -c peak" "^49$"
check biomes    "node audio.js mix | grep BIOMES" "descending true endless ok true"
check mix       "node audio.js mix | grep MIX" "muffle ok true dread ok true"
if [ "$1" != "quick" ]; then
  check fuzz    "node fuzz.js 60"   "violations 0 \[\]"
  check bot     "node bot.js 10 blind" "avg depth" "ERRORS: none"
fi
[ $fail = 0 ] && echo "ALL TESTS PASSED" || echo "SOME TESTS FAILED"
exit $fail
