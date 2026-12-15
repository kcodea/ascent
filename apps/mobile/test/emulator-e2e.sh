#!/usr/bin/env bash
# THE SHELL, END TO END, IN AN ANDROID EMULATOR (R-MOBILE-SHELL-01). Run by .github/workflows/mobile.yml inside the
# emulator step; needs `adb`, `node`, `python3` and `zip`.
#
# The APK under test is the debug build whose boot page reads its feed from http://10.0.2.2:8080 (the build machine,
# as the emulator sees it) and starts the download with nobody to tap. Each case serves a stand-in feed
# (fakeFeed.mjs), starts the app from clean data, and reads the device log for the lines the boot page and the
# stand-in pack print.
#
#   usage: emulator-e2e.sh <path-to-test.apk>
set -u
APK="${1:?usage: emulator-e2e.sh <apk>}"
PKG=com.kcodea.ascent
HERE="$(cd "$(dirname "$0")" && pwd)"
FEED="$(mktemp -d)"
OUT="${E2E_OUT:-e2e-out}"
mkdir -p "$OUT"
FAILED=0

python3 -m http.server 8080 --bind 0.0.0.0 --directory "$FEED" >"$OUT/feed-server.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT

adb install -r "$APK" >/dev/null || { echo "FAIL: install"; exit 1; }

feed()   { node "$HERE/fakeFeed.mjs" "$FEED" "$@" >>"$OUT/feed.log" 2>&1; }
# Start the app and make sure it is really running: a start straight after clearing data is sometimes dropped.
launch() { local i=0; while [ "$i" -lt 5 ]; do adb shell am start -n "$PKG/.MainActivity" >>"$OUT/am-start.log" 2>&1; sleep 3; [ -n "$(adb shell pidof "$PKG" | tr -d '\r')" ] && return 0; i=$((i + 1)); done; echo "NOTE: the app did not start"; return 1; }
stop()   { adb shell am force-stop "$PKG"; }
fresh()  { stop; adb shell pm clear "$PKG" >/dev/null; sleep 2; adb logcat -c; }
logs()   { adb logcat -d 2>/dev/null; }
# wait_for <seconds> <text>: true as soon as the device log contains the text
wait_for() { local n=0; while [ "$n" -lt "$1" ]; do logs | grep -qF "$2" && return 0; sleep 2; n=$((n + 2)); done; return 1; }
save()   { logs | grep -E "ascent-boot|fake-pack|CapacitorUpdater|Capgo" >"$OUT/$1.log" || true; adb exec-out screencap -p >"$OUT/$1.png" 2>/dev/null || true; }
pass()   { echo "PASS: $1"; echo "- PASS: $1" >>"$OUT/summary.md"; }
fail()   { echo "FAIL: $1"; echo "- **FAIL**: $1" >>"$OUT/summary.md"; FAILED=1; }
note()   { echo "NOTE: $1"; echo "- note: $1" >>"$OUT/summary.md"; }

echo "## Shell emulator test" >"$OUT/summary.md"

# 1. First launch: the shell reads the feed, downloads the pack, checks it and switches to it.
feed good; fresh; launch
if wait_for 120 "[fake-pack] ready 9.9.1"; then pass "first launch downloads the pack and runs it"; else fail "first launch did not reach the pack"; fi
if logs | grep -qF "[fake-pack] ready 9.9.1 https://ascent"; then pass "the pack is served from https://ascent"; else fail "the pack's origin is not https://ascent"; fi
save 1-first-launch

# 2. Second launch: straight into the pack, with the feed switched off (no network needed, no boot page).
kill $SERVER 2>/dev/null; stop; adb logcat -c; launch
if wait_for 60 "[fake-pack] ready 9.9.1"; then pass "second launch starts in the pack with the feed offline"; else fail "second launch did not start the pack"; fi
if logs | grep -qF "[ascent-boot] checking"; then fail "second launch showed the boot page again"; else pass "second launch never showed the boot page"; fi
save 2-second-launch
python3 -m http.server 8080 --bind 0.0.0.0 --directory "$FEED" >>"$OUT/feed-server.log" 2>&1 &
SERVER=$!
sleep 1

# 3. A wrong checksum is refused: the pack never runs.
feed badsum; fresh; launch
if wait_for 90 "[ascent-boot] download failed"; then pass "a pack with the wrong checksum is refused"; else fail "a wrong checksum was not reported as a failed download"; fi
if logs | grep -qF "[fake-pack]"; then fail "a pack with the wrong checksum RAN"; else pass "the refused pack never ran"; fi
save 3-bad-checksum

# 4. A pack for a newer shell is not downloaded.
feed store; fresh; launch
if wait_for 60 "[ascent-boot] decision store"; then pass "a pack for a newer shell sends the player to the store"; else fail "the runtime check did not answer 'store'"; fi
sleep 6
if logs | grep -qF "[ascent-boot] download start"; then fail "a pack for a newer shell was downloaded"; else pass "it was not downloaded"; fi
save 4-store

# 5. No network: the boot page says so and offers a retry.
kill $SERVER 2>/dev/null; fresh; launch
if wait_for 60 "[ascent-boot] decision offline"; then pass "with no feed the boot page reports offline"; else fail "offline was not reported"; fi
save 5-offline
python3 -m http.server 8080 --bind 0.0.0.0 --directory "$FEED" >>"$OUT/feed-server.log" 2>&1 &
SERVER=$!
sleep 1

# 6. A pack that never says it started is rolled back to the boot page. The plugin decides WHEN (a timer, or the next
#    start), so this case restarts the app once and is reported, not enforced, until its timing is known on a device.
feed silent; fresh; launch
if wait_for 120 "[fake-pack] silent 9.9.1"; then
  sleep 45; stop; adb logcat -c; launch
  if wait_for 60 "[ascent-boot] boot"; then pass "a pack that never confirmed was rolled back to the boot page"; else note "a silent pack was NOT rolled back within 45 s and one restart (see 6-silent.log)"; fi
else
  note "the silent pack never started (see 6-silent.log)"
fi
save 6-silent

# 7-9. THE RUNNING GAME UPDATES ITSELF (R-MOBILE-UPDATE-01). These need the stand-in pack to carry the real game-side
#      update code (UPDATER_JS); without it they are skipped.
if [ -n "${UPDATER_JS:-}" ]; then
  # 7. Up to date: the pack asks the feed and finds nothing newer.
  feed good 9.9.1; fresh; launch
  if wait_for 120 "[fake-pack] checked current"; then pass "the running game finds it is up to date"; else fail "the running game did not report 'current'"; fi
  save 7-update-current

  # 8. A newer pack appears: the running game downloads it, switches to it, and the new one starts.
  feed good 9.9.2; stop; adb logcat -c; launch
  if wait_for 60 "[fake-pack] update available 9.9.2"; then pass "the running game sees the newer pack"; else fail "the newer pack was not seen"; fi
  if wait_for 120 "[fake-pack] ready 9.9.2"; then pass "it downloaded the newer pack and restarted into it"; else fail "the newer pack never started"; fi
  save 8-update-applied

  # 9. A newer game that needs a newer app: not downloaded, the player is pointed at the store.
  feed store 9.9.3; stop; adb logcat -c; launch
  if wait_for 60 "[fake-pack] checked store 9.9.3"; then pass "a newer game for a newer app points at the store"; else fail "the store answer was not given"; fi
  sleep 6
  if logs | grep -qF "[fake-pack] ready 9.9.3"; then fail "a pack for a newer app was installed"; else pass "it was not installed"; fi
  save 9-update-store
else
  note "UPDATER_JS not set: the in-game update cases were skipped"
fi

cat "$OUT/summary.md"
exit "$FAILED"
