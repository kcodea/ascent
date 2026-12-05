# 2026-12-04: Rune cadences arm the turn before they pay

**Owner report:** Bellringer Voss lit up correctly, but the Muckbroker rune never did. It gave no signal that a card was
coming next turn, and its tooltip footer read "RUNE 0/2".

**Cause:** a rune's turn cadence pays at turn SETUP, so in the Shop `runeTurnCountdown` reads `turnsLeft` 2 and then 1,
never 0. `turnPipModel` only fills and pulses at 0, which is right for End of Turn things like Voss. So a 2-turn rune
showed one empty pip forever. The tip footer meanwhile printed `runeTally`'s raw tick ("0/2").

**Fix:**
- `TurnCountdown` gains `atStart`. `runeTurnCountdown` sets it on every branch (Muckbroker, Clockwork Promotion, Rare
  Goods, the Deep, the Gifts, the Summit), and so does `questRepeatCountdown` (same turn-setup payout).
- `turnPipModel` arms an `atStart` countdown at `turnsLeft` 1: every pip lit, the `ready` gold pulse. The words still say
  "Next turn", not "This turn", because the payout lands when the next turn starts.
- `RuneTipBody` passes the countdown to `PowerTipFoot`, so the footer shows the pips with "Next turn" / "In 2 turns".

This also covers a granted rune in the hero power slot (StatusBar reads the same countdown). Rule:
`R-RUNE-CADENCE-ARMED-01`. Test: `packages/ui/src/runeCadenceArmed.test.tsx`.
