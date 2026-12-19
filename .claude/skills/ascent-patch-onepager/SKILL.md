---
name: ascent-patch-onepager
description: Make ASCENT's one-page patch notes image/PDF (the dark navy "PATCH NOTES" sheet with a location banner, highlight cards, Buffs/Nerfs/Changed panels and real card art, posted to Discord). Use when asked for patch notes as a one-pager, a patch notes PDF/image, a shareable summary of what changed, or "the patch note doc". Not for the in-game patch note files (those ship with each PR).
---

# ASCENT one-pager patch notes

**The standard look (owner, 2026-12-05):** the Dec 1 "The Outskirts" and Dec 2 "Aether Cup" sheets. Every sheet
from now on follows it:

- Dark navy page. A location scene bleeds in from the right of the header behind a small gold A + "ASCENT", a huge
  gold-gradient **PATCH NOTES**, the date in bold, a gold pill naming the patch, and a one-line intro.
- Sections: an uppercase white heading, a small caps tag, a hairline rule to the right.
- Patch highlights (big gold numbers), a big feature panel, Buffs ▲ / Nerfs ▼ / Changed panels with `was → now`
  and a unit caption, rule-change cards with struck-through old values, quality-of-life tiles, art showcases,
  "Leaving the Shop" with a red REMOVED stamp, and a closing strip: logo left, "Thanks for playing." right.

`example-spec.json` in this folder rebuilds the Dec 5, 2026 sheet and uses most section types.

```
npm run patch:onepager -- <spec.json> [--out <dir>]
```

Default output: `.local/patch-notes/<spec name>/patch-notes.{pdf,png,html}` (gitignored; never commit the outputs).
1200 CSS px wide, PNG at 2.5x. Needs Chrome or Edge (or `CHROME_PATH`), plus internet for the Outfit font.
Run `npm install` in a fresh worktree first: the script reads live card data through `@game/content` and `@game/sim`.

## Workflow

1. **Collect what changed.** Ask for the date range or "since the last sheet" if it isn't given. Sources, in order:
   the owner's own list; new files in `packages/ui/src/patch-notes/` (older ones in the `patchNotes.ts` archive); merged PRs
   (`gh pr list --state merged --search "merged:>=YYYY-MM-DD" --limit 100`), including Mike's. Only player-facing
   changes: new or changed minions, spells, runes, heroes, rules, modes, collection, and notable fixes.
2. **Check every number against the live game.** The game is the source of truth. `{ "card": "Name" }` pulls the
   CURRENT data, so a balance row's `now` must match it. Read `was` from the PR diff or `git log -p`.
3. **Shape it like the reference sheets:** 2 highlights up top, then the headline feature, Balance (Buffs / Nerfs /
   Changed), Rule changes, Changed cards, other features, Quality of life, New art / Leaving the Shop, and a
   `footer` line for one-line fixes. Cut to the headlines rather than shrinking text. Name the Location (The
   Outskirts), never "Set 2".
4. **Write the spec** next to the output (e.g. `.local/patch-notes/2026-12-05.json`) and run the script.
5. **Look at the PNG** (slice it; it is tall) before sending. Check: no missing art (the script warns), nothing cut
   off, no pill or number squeezed in a narrow balance column (shorten `was`/`now`, move detail to `unit`/`body`).
6. **Send** the PDF and PNG to the owner (SendUserFile).

## Writing rules (player-facing)

- No em dashes and no "--" (the script warns). Short plain sentences. Never "Oath" or "climb".
- Say what the card does now, in game words: **bold** the numbers and keywords that matter.
- Spoiler-light, like the in-game patch notes.

## Spec format

```jsonc
{
  "date": "December 5, 2026",
  "pill": "Rossler",                       // gold pill after the date
  "intro": "One line about the patch.",
  "banner": "apps/web/public/locations/outskirts/flat.webp", // header scene (default); other locations live beside it
  "sections": [ /* in page order */ ],
  "footer": "**Fixed:** ..."                // fine line above the closing strip
}
```

Section: `{ "type", "title"?, "tag"?, "columns"?, "half"?, "items"?, "groups"? }`. `half: true` on two sections in a
row puts them side by side.

Types (default columns):
- `highlights` (one per item): `big` ("+10", "Top 4", "New"), `title`, `body`, `art` on the right.
- `feature` (1): `eyebrow`, `title`, `body`, `art` (a square on the right; `artShape: "card"` for a tall
  cut-out card such as a skin sample), `rows: [{label, value}]`, and `shots: [{src, caption}]`: screenshots in a row
  under the text (`shotCols` e.g. `"3fr 1fr"`, `shotHeight` in px). Screenshots and cut-outs live in
  `.local/patch-notes/assets/` (gitignored). Capture them from a dev server in an isolated headless Playwright, never
  the owner's browser; `?fakeLiveRoom=1` gives a moving fake Live Games directory, and the Finish Studio (dev menu)
  shows a skin's finish under the pointer. Hide `.perfhud` and `.ph-devtools` before capturing.
- `balance` (2): `groups: [{ label: "Buffs", tone: "up" | "down" | "gold", items }]`. Each item: art (runes are
  round), name, optional `pill` ("Reworked", "Adjusted"), type line, short `body`, `was` → `now`, `unit` caption
  ("Beasts", "Cost", "Stats"). Without `was` only `now` shows. Use `columns: 3` for one group each.
- `rules` (2): `eyebrow`, `title`, `body`, `rows: [{label, was, now}]` (old struck through, new in green) or
  `{label, value}`; plus optional art from `card`/`rune`/`art` with a keyword `pill` and a `meta` caption.
- `cards` (2): art, name, `pill`, type line, `body`.
- `tiles` (4): `icon` (one short glyph), `title`, `body`. Quality of life.
- `art` (3): wide art tiles with the name and a `meta` line overlaid. New art.
- `removed` (3): greyscale art with a REMOVED stamp and the name. Leaving the Shop.

Item lookups, then override anything you write:
- `"card": "Name or id"`: name, art, tribe type line (or Spell • Tier), text. Several matches: the live set wins and
  the script warns; pass the id to choose.
- `"rune": "Name or id"`: name, round rune art, Rune/Epic rune line, text.
- `"hero": "Name or id"`: name, portrait, power text.

Text markup in `body`, `meta`, `rows`, `intro` and the footer: `**bold**`; `{tribe:words}` paints words a tribe colour
(beast, kobold, demon, dwarf, dragon, neutral, mech, undead, celestial, spirit, `any`, `gold`, `up`, `down`); tribe
words, Ruby/Rubies and Ale are coloured automatically in bodies; `•` in `meta` separates parts.

## Keep it working

The script is `scripts/patch-onepager.mts`. If the look changes, change it there and rerun `example-spec.json`.
Art comes from `packages/ui/src/art/<minions|spells|runes|heroes|skins|modes>/`; the logo is
`apps/web/public/ascenticon.png`; banners are `apps/web/public/locations/<name>/flat.webp`.
