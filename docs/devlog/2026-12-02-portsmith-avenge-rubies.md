# 2026-12-02 — Portsmith: Avenge (3) gives your Rubies +2/+1 (R-BALANCE-1202-01)

From the owner's location-planner balance plan. Portsmith (Set 2 Kobold, Tier 5, Ward, The Outskirts only) goes from a 6/7
"When a Kobold attacks, cast a permanent Ruby on it" to a 3/8 "Avenge (3): give your Rubies +2/+1" (Gilded +4/+2).

Data only: `avengeRubyStatGain` still existed from Portsmith's pre-2026-11-06 version (combat Avenge, raises the run's
Ruby strength through `gainRubyBonus`, carried back). Its presentation policy was re-added. `onFriendlyAttackPlayRubies`
now has no live card.

Tests: `balance1106.test.ts` (text, stats, one fire on three deaths, Gilded double, two deaths do nothing). The Gem Bastion
Ward test used Portsmith as its Ruby source; it now uses Blazer (Rally: a Ruby on every minion) at 1 Attack.
