---
name: ascent-art
description: Write prompts for and generate ASCENT card art (minions, heroes, skins) in the locked art direction — per-tribe look blocks, the locked habitat + backlight rendering block, the shared style references, and the board-art / codex-art scripts. Use when making, redoing or reviewing card pictures. Not for wiring finished art into the game (use ascent-content).
---

# ASCENT Card Art

The contract is [`docs/art-direction.md`](../../../docs/art-direction.md), locked 2026-12-21 from the owner's and Mike's
votes on all 174 minion pictures and five test rounds the same day. Read it before writing a prompt. Change the
rendering block only with the owner, and test it on the same cards against the last round before locking it.

## Every prompt

1. Start from the prompt shape in §5 of the contract.
2. Paste the tribe block from §3 into SUBJECT. Undead has no block yet: ask the owner first.
3. One character, one absurd BODY feature that IS the mechanic, one calm action. Eye-level or low camera.
4. Say the main colours twice. The background is the creature's real habitat in natural colours, never a tinted
   colour field. Night or a darker background is a per-card option.
5. Paste the rendering block and negatives verbatim.
6. Make 3 versions per card. The owner picks.

## Generating

- `C:\Users\kevin\ascent-art-tools\board-art.ps1 -Jobs <json>` makes Location Builder art. Each job is
  `{id, name, tribe, subject}`. It adds the tribe block, the rendering block and the locked references for you, so
  `subject` holds only the card's own lines (identity and colours, mechanic feature, action, habitat).
- `codex-art.ps1` is the lower-level runner: one fresh Codex session per image, refs attached as style references.
- References: the same 5 for every tribe, in `C:\Game Assets\Ascent Art\Art References\Natural 2026-12-21\`, listed
  in `refs-<tribe>.txt` beside the scripts. Test a new block with `-BlocksFile` and `-RefsFile` without touching the
  live ones.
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
