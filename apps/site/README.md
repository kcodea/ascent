# ASCENT site

The static landing page for ASCENT. Plain HTML, CSS and a little TypeScript, built with Vite. It never imports game
code; art is copied in, not imported.

## Run and build

From the repo root:

- `npm run dev -w apps/site` starts the dev server (copies the art first).
- `npm run build -w apps/site` makes the production build in `apps/site/dist`.
- `npm run sync-art -w apps/site` copies the art from the game's own folders into the site.
- `npm run capture -w apps/site -- <slot>...` (or `all`) re-records captures from the game. See Captures below.

## Deploying

The site deploys to the Cloudflare Pages project `ascent-site`. This is separate from Ship Ascent, which ships the
desktop app.

- `npm run site:preview` builds the site and makes a preview deploy (branch `preview`). It may be run freely.
- `npm run site:deploy` is the production deploy. Run it only after an owner (Mike or Kevin, either one) has explicitly said go for that deploy. The
  script refuses unless you also pass `--owner-approved`, which is only for after that:
  `npm run site:deploy -- --owner-approved`.
- Add `--dry-run` to either one (for example `npm run site:preview -- --dry-run`) to print the wrangler command it
  would run. It does not build, does not need credentials, and does not deploy.

Both need two environment variables set: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The token needs the
Account, Cloudflare Pages, Edit permission. If either variable is missing the script stops with exit code 2 and names
it.

Cloudflare Web Analytics needs no code. Turn it on with one toggle on the Pages project in the Cloudflare dashboard.

## Terms and privacy pages

`/terms` and `/privacy` are built from `legal/terms.md` and `legal/privacy.md` (the reader is `scripts/legal.mjs`;
`vite.config.ts` fills the shells in `terms/` and `privacy/`). Edit the text in the two `.md` files. An item in
`[square brackets]` is a blank still to fill in: while one remains, that page shows a draft banner and is hidden from
search engines, and the game must not ask players to agree (`src/legal.test.ts` checks it).

`/support` is a plain page, `support/index.html`. It is the Support URL on the App Store listing, so it must keep
showing the support address.

## Patch notes

`/patch-notes` lists every major update and `/patch-notes/<name>` is one update's page. **A new update is one new folder**,
`updates/<name>/update.json`; there is no page to write. Copy the newest one and change it:

1. `order` is one higher than the last, `live` is `false` while you work. A draft shows in `npm run dev -w apps/site` and in
   `npm run site:preview`, never in a production build.
2. `sections` is the page from top to bottom. `type` picks the layout (`scripts/updates.mjs` describes each one):
   `spotlight` (one hero or big thing), `core` (a pinned scene that plays as you scroll), `picker` (point at or tap a tile to
   see its card), `heroes` (one scene each, with the hero power as a button that plays it), `cards`, `tiers` (a Shop Tier slider over numbers that grow), `roster` (minions joining and leaving), `forge` (a recorded clip from `public/captures`, then the runes), `changes` (balance, before and after, with `pairs` for a hero whose Ancient changed), `tiles` (with `flags` for a row of tribe flags) and
   `list`. `scene` puts a painted location above a section, `tone` gives it its colour (`tone-*` in `src/styles/patch.css`).
3. Art goes in `src/artManifest.json` under `patch/`. Balance numbers are never typed: `changes` and `cards` name the game's
   own files in `packages/ui/src/patch-notes/cards`.
4. Make the picture a pasted link shows, `public/share/<name>.jpg`, with the site running:
   `node apps/site/scripts/share-card.mjs <its address> <name>`. It photographs the cover, so do it again if the title or cast changes.
5. Set `live` to `true` for the production deploy that goes with the release. To announce it earlier, keep a `soon` line, which
   the cover shows; take it out (and set `date` and `tag`) at the release. `src/updates.test.ts` checks the page.
6. Point the desktop launcher's parchment at it: `apps/desktop/launcher/majorUpdate.cjs` and its picture, `launcher/art/major-update.webp`.

## Before the first production deploy

None of these are done yet. Tick every one before the first `site:deploy`:

- [x] Real captures are recorded and every placeholder still in `public/captures` (and `public/share.jpg`) is
      replaced. See the Captures section below.
- [x] `og:image`, `og:url` and `<link rel="canonical">` in `index.html` carry https://projectascent.app in full
      (pinned by the share metadata test in `src/site.test.ts`).
- [ ] Cloudflare Web Analytics is switched on (the one toggle on the Pages project).
- [ ] The Pages project `ascent-site` exists with `main` as its production branch (create it with
      `--production-branch main`). Without that, `site:deploy` only makes another preview.
- [x] An owner has explicitly said go for this production deploy.

## Captures

Each capture slot is a still poster (`public/captures/<slot>.jpg`) that shows first. If a clip exists for the slot, the
visitor allows motion, and the clip actually plays, it replaces the poster. Otherwise the poster stays. To add a
clip, drop `<slot>.webm` and `<slot>.mp4` in `public/captures` and add the slot to `CLIPS` in `src/captures.ts`.

The captures are recorded by `scripts/capture.mjs` (one routine per slot in `scripts/captureRoutines.mjs`). It starts
the game's dev server itself with no backend, blocks the browser from everything but this machine, plays a fresh
guest Practice game to each moment, records the screen, and writes the poster, webm and mp4. The share picture,
`public/share.jpg`, is separate: `node apps/site/scripts/share-card.mjs <address of a running copy of the site>`
photographs the top section. Both need Chrome (set `CHROME_PATH` if it is not in the default
place). Watch every re-recorded clip once before committing it.

`career-chart` is the one exception to "a real guest game": a guest has no match history, so its routine
(`scripts/captureCareer.mjs`) fills the Career page with made-up games (invented ratings, dates and placements;
boards and runes from real bot-played games of the live set). It needs a dead local backend address to render:
`CAPTURE_BACKEND=http://127.0.0.1:9 CAPTURE_BACKEND_KEY=capture npm run capture -w apps/site -- career-chart`.
Record it on its own, not with `all`.

Clip rules:

- 4 to 8 seconds, and it loops cleanly.
- Cropped to the subject, not the whole screen.
- Two files: webm (VP9) and mp4 (H.264, faststart).
- No audio.
- At most 1280px wide and 1.5 MB per file.
- The poster is the clip's clearest moment (it is all a visitor with reduced motion sees).

After a UI change, re-record the affected slots from this table.

| Slot | What it must show |
| --- | --- |
| `discover-timer` | A Discover open with the turn timer visibly frozen. |
| `gold-fuse` | The Gold Fuse filling as Gold is spent, then the timer starting. |
| `rearrange` | A minion being dragged to a new slot after the turn's time is up. |
| `save-continue` | Save & Quit, then the title screen's Continue. |
| `runeforge` | A four-rune offer and one being bought. |
| `ancient-select` | The whole awakening: the meter fills, the six Ancients slam in, three are offered, one is picked. |
| `career-chart` | The Career chart with a game pinned, its board and runes showing. |
| `pack-opening` | A pack opened in the Pack Shop and its five cards turned over. |

Mode stills (one still each, 640x360, no clip):

| Still | What it must show |
| --- | --- |
