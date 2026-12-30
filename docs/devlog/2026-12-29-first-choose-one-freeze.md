# The freeze on the first Choose One pick

Mike's PC froze for 0.1 to 0.2 s on the first Choose One pick of a session, and never again.

- **It is not Choose One.** That pick was just the first time a shared board effect (`moveFx`) was drawn. Their program was built at boot
  (`linkShader`), but a driver finishes a program at its first *draw*, once per canvas, and the page waits. Any other first board effect should pay the same.
- **Fix:** `drawOnce` puts one speck, too faint to see, on each real canvas for two frames once the program is built. The desktop splash waits for it (`whenLooksDrawn`).
- **Lesson: a draw into a small render texture did not help.** It counts as a different setup, so the first draw on the real canvas still froze.
- **How it was found:** a production bench build in headless Chromium. With no graphics card the same freeze is 4 to 10 s, so it stands out in a trace: the main
  thread sits in `GLES2::ReadPixels`, waiting for the GPU to finish the first draw.

| Longest frame, cloud, no graphics card | before | after |
|---|---|---|
| First Apples | 4.1 to 8.4 s | 0.23 s |
| First Crest of the Climb, aimed | 7.8 s | 0.58 s (0.27 s the second time) |

Not timed on a real card yet. Most other effect families are still only built at boot, not drawn (R-PERF-FX-FIRST-DRAW-01).
