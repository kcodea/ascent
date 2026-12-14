# 2026-12-14 — The phone zoom settles (R-PHONE-ZOOM-SETTLE-01)

Found while gating the phone apps on performance (plan: `docs/superpowers/plans/2026-12-10-mobile-apps.md`, section
11). The phone benchmark on an iPhone 17 gave shop 15 fps and fights 10 fps on some launches and a clean 60 on others.

**Cause.** On a phone the stage is fitted by writing the meta viewport (`applyPageStage`, R-PHONE-PAGESCALE-01). The
browser answers with a `visualViewport` resize, and its size is rounded to whole layout px. Fitting that answer gave a
layout one px narrower, so a new meta viewport, so an answer one px wider: `width=2234` / `width=2233`, four times a
second, for the whole run. Every step ran `publishFit`, and `pixiStageFollow` resized every Pixi canvas (1,247 viewport
resizes, 6,299 canvas resizes in one run). Whether a launch fell in was luck of rounding. It only happens with the
in-run zoom on (the menus fit a whole width), and it is cheap without effect canvases, which is why `nofx` and
`nophonezoom` both "cured" it.

**False leads, for the next person.** Lost WebGL contexts (they were screen-change teardowns), heavy effects, and the
phone locking (a stalled run recovered after a lock only because the page re-fitted on `pageshow`).

**Fix.** `samePageFit` in `stage.ts`: a fit for the same screen within 1.5 screen px and with the same switches is the
fit already applied; nothing is written and no listener is told. Real changes are tens of px or a different switch.

**Verified.** `stageZoomSettle.test.ts` replays the traced bounce (fails with the slack off). On the phone: one run on
the fixed build at 58 to 60 fps, 13 viewport resizes; the off-by-one answer arrived and was ignored, and a rotation
mid-run re-fitted and settled. Not verified on Android or an older iPhone.

**Also here.** The phone bench never pressed the return gem after a fight; it waited out its 90 s limit, and that idle
time was counted as fight frames. It now presses `.etbwrap.ready` a second after it lights (a run took 304 s, now 186 s).
Benchmark numbers from before this date overstate fight time.

**Tooling that found it** (spike branch `spike/mobile-capacitor`, not merged): counters for stage changes, canvas
resizes and viewport events, and a ring trace of the last 30 viewport resizes with the meta viewport at each, uploaded
with the bench report. Worth porting to main if a phone stall shows up again.
