# Cascades' place is live in every build (2026-12-15)

Owner: "fix the cascades parallax - it isnt working, and i want it to work. please fix immediately".

**Cause.** Cascades (Set 5) went live on 2026-12-14 and shipped in v0.2.32, but its place was still `provisional: true`.
`locationOfSet` hides a provisional place outside developer builds, so the shipped game showed the plain gate and the plain
hero-select backdrop: no travel, no parallax, no parchments. It worked on every dev server, which is why nobody saw it.

**Fix.** The mark is off `CASCADES` (`packages/ui/src/locationReveal/locations.ts`). `locationOfSet('set5', false)` now answers it.
Rule R-LOCATION-16: a set that goes live takes its place live with it.

**Still owed.** Its own travel and ambience sounds (`ride-cascades`, `ambience-cascades`); those cues stay silent.

**Lesson.** Check a location in a production build, not a dev server, before its set goes live.
