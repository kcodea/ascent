# The intro film

Owner, 2026-12-22: the finished trailer ("The Climb") plays when the game loads for players who have not seen it. It is the
whole 3:40 film: it ends on the ASCENT logo and stays there until Skip (his ask after the first preview).

- **Where it hooks in.** `IntroFilm` mounts in Game and waits for `releaseIntro()`, called as the loading splash
  (Boot.tsx) or the launcher's light (launcherBoot.ts) starts to fade. The film is already loaded by then.
- **Why it ships in the game.** Fetching it later would keep updates smaller, but a new player needs it at their first
  Enter, the one moment it has not downloaded yet. AV1 keeps the 1080p file small; phones get a small H.264 copy
  at `m1/intro/intro.mp4`, and the `m1/` path makes the phone pack drop the big one by itself.
- **The desktop shell has no byte ranges**, so there the film is read into memory once and played from a blob.
- **It never plays by itself** on a dev server, under browser automation (`navigator.webdriver`), with reduced motion, or
  with a Versus match to resume. `?intro=1` forces it.
- **Re-encoding.** Source and cut list: the trailer folder's `cut9-smooth.json`; 1080p libaom-av1 crf 42 and 960x540 x264.
