# The fonts ship with the game (R-FONTS-BUNDLED-01)

2026-12-14. Owner: "Fix them" (privacy-policy survey, item 3). The game and the site linked Google Fonts at runtime,
which sends every player's IP address to Google to draw text and leaves a phone app with fallback fonts offline.

`node scripts/fetch-fonts.mjs` saves the stylesheet and woff2 files Google serves a current Chrome for the exact
`family=` list each page used, rewrites the URLs to local paths, and writes `public/fonts/` for the game and the
site. Same bytes as before, so no visual change is expected; all subsets are kept (a Cyrillic name still renders in
Nunito Sans). Files are named by content hash and cached as immutable.

Why not @fontsource packages: they are a different build of the same families (versions and subsetting differ), so
"identical to today" could not be promised.

To add or change a family: edit `TARGETS` in the script, run it, commit the output. `--check` runs offline.
The wordmark tuner's load-any-Google-font path is now DEV only. The dashboard (internal) was left alone.
