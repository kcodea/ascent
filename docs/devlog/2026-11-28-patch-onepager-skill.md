# 2026-11-28: one-pager patch notes skill

Owner ask: the navy-and-gold "PATCH NOTES" one-pagers posted to Discord (Nov 23 and Nov 25 sheets) must be
repeatable, and saved to the repo so Mike can make them too.

- `scripts/patch-onepager.mts` (`npm run patch:onepager -- <spec.json>`): a JSON spec in, a single-page PDF, a 2x PNG and
  the HTML out, in `.local/patch-notes/<spec>/` (gitignored). Items can name a card, rune or hero and get the live name,
  art, tier/cost badge, type line and text from CARD_INDEX / RUNES / HEROES. Five layouts: cards, tiles, balance,
  icons, feature. Renders with playwright-core against the installed Chrome or Edge (`CHROME_PATH` overrides).
- `.claude/skills/ascent-patch-onepager/` (tracked by the existing `!.claude/skills/ascent-*/` rule): the workflow
  (collect changes, check numbers against the live game, group, render, look at it, send), the spec format, and
  `example-spec.json`, which rebuilds the Nov 25 sheet as the regression check.
- The first two sheets had no source kept anywhere, so the look was rebuilt from the images.
