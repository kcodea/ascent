---
name: ascent-art
description: Write prompts for and generate ASCENT card art (minions, heroes, skins) in the locked art direction — per-tribe look blocks, the frozen rendering block, locked style references, and the board-art / codex-art scripts. Use when making, redoing or reviewing card pictures. Not for wiring finished art into the game (use ascent-content).
---

# ASCENT Card Art

The contract is [`docs/art-direction.md`](../../../docs/art-direction.md), locked 2026-12-21 from the owner's and Mike's
votes on all 174 minion pictures. Read it before writing a prompt. Never write a new rendering block: every rewrite
after 2026-10-28 made results worse.

## Every prompt

1. Start from the prompt shape in §5 of the contract.
2. Paste the tribe block from §3 into SUBJECT. Undead has no block yet: ask the owner first.
3. One character, one absurd BODY feature that IS the mechanic, one calm action. Eye-level or low camera.
4. Name the main colour, then a background opposite in value AND hue. Vary background colours across a batch. No
   yellow or gold unless nothing else contrasts.
5. Paste the rendering block and negatives verbatim.
6. Make 3 versions per card. The owner picks.

## Generating

- `C:\Users\kevin\ascent-art-tools\board-art.ps1 -Jobs <json>` makes Location Builder art. Each job is
  `{id, name, tribe, subject}`. It adds the tribe block, the rendering block and the locked references for you, so
  `subject` holds only the card's own lines (identity, mechanic feature, action, camera, background colour).
- `codex-art.ps1` is the lower-level runner: one fresh Codex session per image, refs attached as style references.
- Locked references: `C:\Game Assets\Ascent Art\Art References\Locked 2026-12-21\<tribe>\` (5 per tribe), listed in
  `refs-<tribe>.txt` beside the scripts.
- The PC loses power under load. Run one batch at a time.

## Owner rules that keep coming up

- Wire art only when the owner names it, and only when the filename matches the card (see `ascent-content`).
- Wire exactly as drawn. No toning or recolouring. Flag a piece that looks off instead.
- Never fake illustration in CSS or SVG.
- Never remake a picture the owner already calls a winner.
- Undead: don't overdo skeletons.
- Runes have their own template: a dark smooth background, an ornate themed frame and a glossy glowing gem window.

## When a rule changes

Update `docs/art-direction.md` in the same PR. If the owner overrules a tribe block, change the block, not just
one prompt.
