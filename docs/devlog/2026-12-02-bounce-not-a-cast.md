# 2026-12-02 — A bounce is not a cast (R-RUBY-01 rewritten) + the Bounce pill

Owner: "for reflektion - a 'bounce' is not a cast, therefore special ruby effects should not trigger on it. create a
keyword pill for bounce stating that it does not count as a cast of the spell or effect".

The only special-Ruby effect that rode a bounce was the Warding Ruby's Ward (the 2026-09-23 "whole Ruby" ruling, now
reversed). Gold / Splinter / Ripple / Dark riders already fired only on the real cast. Changes:
- `ARENA_EFFECTS.rubyPlayedBounce` (Reflektion, Splintered Ruby, Resonance Idol; both phases) no longer passes the
  keyword rider to `gainRubyStats`.
- The Shop Candle Conduit / Conduit rune hop no longer calls `grantRubyKeyword` (the combat hop never did).
- Rune of Redirection's second landing is a real cast, unchanged.
- New glossary pill `bounce` (Spells & tokens; `detectRe` /\bbounce[sd]?\b/i): "The stats land again on another
  friendly minion. A bounce does not count as a cast of the spell or effect."
- Rules: R-RUBY-01 rewritten (old report kept as superseded evidence); the special-Ruby rule and R-REFLEKTION-01 reworded.
