# Phones keep their sounds at half size (2026-12-22)

The owner's iPhone reports (v0.2.38) held 73 to 97 MB of decoded sound in 9 of 10 in-game crashes: the largest memory
the game can measure (pictures 35 to 59 MB, WebGL buffers 13 to 22 MB). That does not prove sound caused them; the
browser does not expose the rest.

A decoded clip is 32-bit float PCM. A phone now stores it as 16-bit samples (`audio/packedClips.ts`) and builds the
float buffer on play, keeping about 12 MB of the latest ones built. The LRU cap still counts float bytes, so a phone
holds the same clips as before. Same test fight, Chrome as an iPhone: 78.1 MB before, 51.2 MB after.

Not chosen: a lower decode rate. 32 kHz was tried in October and the owner heard it (R-TOUCH-AUDIO-QUALITY-01).

Measuring trap: that day's frame timings were useless, because four ffmpeg jobs from another session held 84% of the
CPU. Check the load before comparing frame numbers.
