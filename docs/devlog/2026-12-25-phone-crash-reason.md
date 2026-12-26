# The iPhone app records why iOS closed the game (2026-12-25)

After v0.2.44 the game still closed itself on Mike's iPhone (about 20 minutes in, no memory warning, over 2 GB free).
This entry is what was ruled out, and the recorder that should give the reason next time.

**No leak in the game's own code.** Twelve rounds of the phone build in Chrome, with a forced clean-up after each: game
data 56 to 80 MB, sound and other buffers 62 to 78 MB, pictures and page elements flat, and the growth slows down.

**The simulator did not reproduce it.** Two one-hour games (rounds 11 and 15) stayed alive. The page rose to about
600-700 MB by rounds 4-5 and read 662 MB at round 9. The Macs were overloaded: about half the readings failed and there
are none after round 9. The simulator has neither the phone's memory limits nor its graphics chip.

**The recorder** (`CrashNotes.swift`, R-MOBILE-CRASH-NOTES-01). WebKit writes why it lost a page into the log of the app
around it, and an app may read its own log (`OSLogStore`). Learned by closing the page on purpose in the simulator:

- The store ignores the start position and returns the whole session, so each line's date is checked.
- `reason=` alone is no filter: WebKit writes it for ordinary drawing (`freezeLayerTree`), dozens of times.
- Reading took 3.5 to 8.6 s on a slow Mac. It has its own queue, the app answers after 20 s at most, the page waits 30 s.
  The finished recorder, asked the way the next page asks, answered in 12 s with `reason=Crash`.

The app runtime goes from 2 to 3, so this needs a release and a new TestFlight build together: each accepts only the
other's runtime.
