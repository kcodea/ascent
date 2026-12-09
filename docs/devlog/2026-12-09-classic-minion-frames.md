# Classic minion frames: a player setting (2026-12-09)

Owner: "i want to create a setting in the settings menu that allows players to select the old frame options we had
before this new version. the ones on 2.30". Asked whether Classic should bring back the whole 0.2.30 look or only the
frame, he chose "Old frame, today's art". Rule: `R-MINION-FRAME-STYLE-01`.

## What shipped

- `packages/ui/src/minionFrameStyle.ts`: the setting (`ring` default, `classic`), saved on the device under
  `ascent.minionFrameStyle`, the same shape as `tierBadgeStyle.ts`.
- `apps/web/public/frames/minion-classic/`: the 97 frame files of tag `v0.2.30`, byte for byte, under the same names
  as today's `frames/minion/`. `minionFrameFile(..., style)` picks the folder.
- `styles.css`, block "CLASSIC MINION FRAME": `.card.compact.stdframe.classicframe` puts back the 0.2.30 frame box
  (1.6931 / 0.8465 / 1.1191), `--frameY: 0.03`, `--tier: 0.8672`, the old outline mask and the old inner shadow.
  Nothing about the art is overridden.
- The picker ("Minion frames") in `PhSettings.tsx` (Board) and `EscMenu.tsx`, with two preview images in
  `frames/minion-preview/`.

## Decisions worth knowing

- **Frame only.** The art keeps today's window, zoom 1, boost 1, mirrored edges and `cardArt.data.json` nudges. The
  old oval's opening is narrower than the ring's, so Classic shows a little less of the same picture.
- **Not preloaded unless picked.** `splitPublicArt` drops `frames/minion-classic/` for a ring player, so the second
  frame set (about 9.9 MB on disk) is never fetched or held by them. A Classic player gets it in the plan at boot;
  switching mid-session warms the single-tribe frames at once and two-tribe frames on first sight.
- **The Classic files are frozen.** `npm run frames:build` does not make them. A new tribe or a new two-tribe pairing
  needs its Classic frame added by hand (the 0.2.30 build recipe is in git history at that tag);
  `minionFrameStyle.test.tsx` fails when a ring frame has no Classic twin.
- **Device setting, not account-synced**, like Tier medallions.
- Taunt shields and spell frames are unchanged in both styles. The DEV Glass Edge repaint is not read by Classic.

## Not checked

- Classic was looked at on a Compendium card (Kennelmaster) only, not on a full board in combat, and not on a phone.
- The measured numbers other code derives from the ring (`rebirthCrown.ts`, `cardPillsConfig.ts`) were left alone: the
  two frames share width and bottom rim, so stat and keyword seats do not move, but the Reborn crown was not viewed
  on a Classic frame.
