# iPhone app: notes that explain a crash (R-MOBILE-CRASH-NOTES-01)

Owner: "my game on mobile crashed last night. can you find it and look through the metrics to figure out why?"

Two crashes on v0.2.39 (16 and 28 minutes in, at least nine fights each). The numbers the page can see were among the lowest of
any recent crash: sound 45 to 48 MB (70 to 95 before), about 90 MB with pictures and WebGL. So what we can count is not what
closed it. No error was recorded, and the phone had saved no Jetsam report.

**A 13-round game in Chrome as a phone** (v0.2.39, a bot, 6.5 minutes, after a garbage collection each round): game data 48 to
63 MB, page process 502 to 615 MB, graphics process 493 to 781 MB, most of it by round 5. No runaway leak: a high plateau.
It cannot show what WebKit holds on an iPhone.

**So the app takes notes** (`CrashNotes.swift`) and the crash report carries them as `payload.shell`:
- `closed`: `page` or `app`, from the app's launch time against the page's start.
- `recent` (every 5 s, 3 minutes) and `minutes` (one a minute, an hour): the whole phone's free, in use and compressed MB, and
  heat. An app may not read another process's size, but when the page dies its memory comes back: **the jump in free memory
  after the crash is roughly what the page held.**
- `events`: launch, memory warnings, background and back, heat.

**Reading it.** A missing memory warning proves nothing: iOS warns the process over its own limit, and that is the page's, not
the app's. Private WebKit calls that name a reason were left out: they put a store upload at risk.
