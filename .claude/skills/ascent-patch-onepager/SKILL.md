---
name: ascent-patch-onepager
description: Make ASCENT's one-page patch notes image/PDF (the navy-and-gold "PATCH NOTES" sheet with real card art, posted to Discord). Use when asked for patch notes as a one-pager, a patch notes PDF/image, a shareable summary of what changed, or "the patch note doc". Not for the in-game patchNotes.ts entries (those ship with each PR).
---

# ASCENT one-pager patch notes

One sheet, house look: navy gradient, gold A logo, gold-framed panels, real card art with tier badges, tribe words in
tribe colours, a balance "was → now" grid, and a footer line. A JSON spec goes in; a single-page PDF, a 2x PNG and the
HTML come out. `example-spec.json` in this folder rebuilds the Nov 25, 2026 sheet and shows every layout.

```
npm run patch:onepager -- <spec.json> [--out <dir>]
```

Default output: `.local/patch-notes/<spec name>/patch-notes.{pdf,png,html}` (gitignored; never commit the outputs).
Needs Chrome or Edge installed (or `CHROME_PATH`), plus internet for the Outfit font (falls back to Segoe UI).
Run `npm install` in a fresh worktree first: the script reads live card data through `@game/content` and `@game/sim`.

## Workflow

1. **Collect what changed.** Ask for the date range or "since the last sheet" if it isn't given. Sources, in order:
   the owner's own list if they gave one; new entries at the top of `packages/ui/src/patchNotes.ts` (the in-game
   notes, newest first, dated); merged PRs (`gh pr list --state merged --search "merged:>=YYYY-MM-DD" --limit 100`).
   Only player-facing changes go on the sheet: new or changed minions, spells, runes, heroes, rules, and notable fixes.
2. **Check every number against the live game.** The game is the source of truth (stats, tier, text). Never copy a
   number from a PR title or memory. `{ "card": "Name" }` pulls the CURRENT data, so a balance row's `now` must match
   it. For `was`, read the old value from the PR diff or `git log -p`.
3. **Group into sections** the way the reference sheets do: New minions / New runes / Joining <Location> / Balance /
   Changed: <card> / Also changed, plus a footer for one-line fixes. 6 to 20 items reads well. Long patches: cut to the
   headlines rather than shrinking text. Name the Location (The Outskirts, The Underbelly), never "Set 2", in tags
   players see, unless the owner says otherwise.
4. **Write the spec** next to the output (e.g. `.local/patch-notes/2026-12-01.json`) and run the script.
5. **Look at the PNG** before sending it (Read the file). Check: no missing art (the script warns), nothing cut off,
   columns balanced, no orphan words in headings. Fix and rerun.
6. **Send** the PDF and PNG to the owner (SendUserFile) with the output path.

## Writing rules (player-facing)

- No em dashes and no "--". Short plain sentences. Never "Oath" or "climb".
- Say what the card does now, in game words: **bold** the numbers and keywords that matter.
- Fine print (`fine`) carries Gilded values and edge rules: "Gilded: +4/+4. Never itself."
- Spoiler-light, like the in-game patch notes.

## Spec format

```jsonc
{
  "date": "November 25, 2026",
  "subtitle": "Content and balance",          // small caps line under the date
  "sections": [ /* in page order */ ],
  "footer": { "left": "**Fixed:** ...", "right": "..." }
}
```

Section: `{ "title", "tag"?, "layout"?, "columns"?, "half"?, "body"?, "items": [...] }`
- `tag`: the small caps note on the right of the heading ("The Outskirts", "Was, now").
- `half: true` on two sections in a row puts them side by side.
- `body`: a paragraph under the items (the icons layout uses it).

Layouts (default columns in brackets):
- `cards` (2): art left, name, type line, text, fine print. Use 3 columns for short texts, 1 inside a half panel.
- `tiles` (4): art on top, centered text. For cards joining a set, or anything short.
- `balance` (3): art, name, type line, big `was → now`. Green when the total stats went up, red when down; set
  `"dir": "buff" | "nerf" | "same"` for non-stat changes (tier moves: a lower tier is a buff). No tier badge here.
- `icons` (5): small art with a label under each, then the section `body`.
- `feature` (1): one big card for a headline change, with `rows` like `[{ "label": "Was", "value": "+3/+3, permanently" }]`.

Item: look one up, then override anything:
- `"card": "Name or id"`: name, art, `T<tier>` badge, type line (tribes in colour + stats, or Spell + Gold) and text.
  If the name matches several cards, the live set wins and the script warns: pass the id to choose.
- `"rune": "Name or id"`: name, rune art, Gold cost badge, Basic/Epic line, text. Add the tribe yourself:
  `"meta": "Epic • {kobold:Kobold}"`, or `"Basic • {any:Any warband}"`.
- `"hero": "Name or id"`: name, portrait, "Hero" line, power text.
- By hand, or to override: `name`, `art` (repo-relative path), `badge` (`null` hides it), `meta`, `body`, `fine`,
  `was`, `now`, `dir`, `label`, `rows`, `frame` (`"rune"` gives the purple rune frame).

Text markup in `body`, `fine`, `meta`, `rows` and the footer:
- `**bold**`
- `{tribe:words}` paints words a tribe colour: beast, kobold, demon, dwarf, dragon, neutral, mech, undead, celestial,
  spirit, plus `any` (lavender, for "Any warband"), `gold`, `up` (green), `down` (red).
- Tribe words (Beast, Kobold, Demon, Dwarf, Dragon, ...), Ruby/Rubies and Ale/Dwarven Ale are coloured automatically
  (not in section titles). `•` in `meta` separates parts with a gold dot.

## Keep it working

The script is `scripts/patch-onepager.mts`. If the look changes, change it there and rerun `example-spec.json` to
check nothing else moved. Art comes from `packages/ui/src/art/<minions|spells|runes|heroes|skins>/<id>.webp`; the logo
is `apps/web/public/ascenticon.png`.
