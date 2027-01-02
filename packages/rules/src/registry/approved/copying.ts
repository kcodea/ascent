/**
 * APPROVED RULES — domain `copying`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';
import { HANDOFF, AVWIN_HANDOFF } from './shared';

export const COPYING_RULES: GameRule[] = [
  {
    id: 'R-COPY-01',
    title: 'Plain copies',
    statement:
      'A plain copy is a fresh base copy: no copied buffs or instance modifications; it does not inherit '
      + 'attachments, granted keywords, learned effects, improved values or counters; it is non-Gilded unless '
      + 'the effect says otherwise. Applicable Auras still affect it, because Auras are global and were not '
      + 'copied from the source.',
    domain: 'copying',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: HANDOFF, quote: 'A plain copy is a fresh base copy of that card.' }],
    // Pinned by the Bellringer Voss cases: "the copy is PLAIN — buffs on the original are not carried"
    // (base stats asserted, golden=false). One representative probe; broader plain-copy sweep is future work.
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2Neutral.test.ts'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-COPY-02',
    title: 'Exact copies',
    statement:
      'An exact copy is literally an exact copy of the current card instance: it retains all buffs, effects, '
      + 'attachments, granted keywords, improved values, learned effects, counters and other card-owned state. '
      + 'Engine-owned pending events, callbacks and queue bookkeeping are NOT part of the card instance and '
      + 'must not be duplicated. Any uncertain field boundary is surfaced for an owner ruling.',
    domain: 'copying',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: HANDOFF, quote: 'An exact copy is literally an exact copy of the current card instance.' }],
    // Pinned by the Copycat suite: stats, keywords, gilding and accrued per-instance improvements all copy
    // ("exactly means exactly"); the engine-owned-state boundary is the suite's deliberate exclusion list.
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/copycat.test.ts'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-AVWIN-03',
    enforcement: { kind: 'oracle', refs: ['temporalWindow'] },
    title: 'Exact copies inherit progress',
    statement:
      'An exact copy inherits accrued Avenge progress and used/unused once-per-combat state from the '
      + 'copied instance.',
    domain: 'copying',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: AVWIN_HANDOFF, quote: 'Exact copies inherit progress.' }],
    currentBehaviour:
      'Recruit-phase exact copies (Xerox\'s Copy Machine, owner ruling 2026-08-15) spread every '
      + 'per-instance field including permanent progression (`summonBonus`) — conforms. No effect creates '
      + 'an exact copy of a source with ACCRUED mid-combat window progress or a SPENT once-per-combat '
      + 'latch headlessly today, so the in-combat halves are approved-but-unenforced (no reachable '
      + 'scenario; see the PR-3 devlog).',
  },
  {
    id: 'R-AVWIN-04',
    enforcement: { kind: 'oracle', refs: ['temporalWindow'] },
    title: 'Plain copies reset progress',
    statement:
      'A plain copy begins with zero accrued counters and all instance-scoped triggers unused.',
    domain: 'copying',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: AVWIN_HANDOFF, quote: 'Plain copies reset progress.' }],
    currentBehaviour:
      'Conforms: plain copies are minted fresh from the card index (Bellringer Voss, Re-Pete\'s rule), '
      + 'so no per-instance counter can ride along.',
  },
  {
    id: 'R-AVWIN-08',
    enforcement: { kind: 'oracle', refs: ['temporalWindow'] },
    title: 'Used state is part of an exact copy',
    statement:
      'If the source has already spent a once-per-combat effect, an exact copy also has that effect '
      + 'marked used.',
    domain: 'copying',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: AVWIN_HANDOFF, quote: 'Used state is part of an exact copy.' }],
    currentBehaviour:
      'Approved-but-unenforced: no effect creates an exact copy of a body mid-combat AFTER a '
      + 'once-per-combat latch was spent (the only reachable exact copies are recruit-phase, where combat '
      + 'latches do not exist). Becomes enforceable the day such an effect ships.',
  },
  {
    id: 'R-RECALLER-SECONDDRAFT-01',
    title: 'Recaller copies Second Draft; Second Draft can never take Recaller',
    statement:
      'Recaller (d2_recaller) copies the last Shop spell cast this turn, Second Draft included (owner 2026-12-06). The '
      + 'replay loop (Second Draft returns Recaller, the replayed Recaller copies Second Draft again) is closed on the other '
      + 'end: Second Draft (targetNotCards: d2_recaller) can never target Recaller. The aim lights no Recaller, a drop on '
      + 'Recaller snaps the spell back to hand unspent, the run refuses the cast, and a random or named cast never picks '
      + 'Recaller. One helper (spellRefusesTarget) decides it on every path, the same one that refuses a Gilded target. '
      + 'The card text says "(except for Recaller)". Other spell copiers (Spellvault Drake, Sequencing, rune echoes) '
      + 'still skip Second Draft (NO_COPY_SPELL_IDS).',
    domain: 'copying',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-06', quote: 'recaller doesnt grant second draft, but it should second draft should not be able to target recaller' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts spellRefusesTarget; factories.ts battlecryCopyCastSpell; packages/sim/src/recruit.ts battlecryCopyCastSpell; reducer.ts cast refusal; packages/ui/src/Recruit.tsx aim' },
    ],
    currentBehaviour: 'Conforms from 2026-12-06. Before, Recaller skipped Second Draft (2026-08-07 loop fix).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ownerFixes0807b.test.ts'], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: 'R-CORE-NOCOPY-01',
    title: "The Shard Weaver's Core can never be copied",
    statement:
      'There is only ever one Core. No spell, hero power, Ancient, rune or minion makes a second one, whatever it has awakened into, in the Shop or '
      + 'in a fight, on either side. An aimed copy (Mirror Image, Copycat, Copy Machine) can\'t be aimed at it and is not spent. A copy of a random, '
      + 'highest or first minion passes over it and takes the next one; a copy of a fixed minion (your left-most, the one to the left) does nothing. '
      + 'Nobody gets a Core from an opponent\'s board either. Coming back is not a copy: with Rise, Rebirth, Reclaim or Crucible the same one Core returns, once.',
    domain: 'copying',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, project thread 2027-01-02', quote: 'Shardweaver\u2019s core shouldn\u2019t be copyable from spells or hero powers. The minion should not be able to be duplicated' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts canCopy (spellRefusesTarget; simulate.ts grantToHand and every combat copy; recruit.ts conjureToHand, grantMinionToHandOrBoard, makeContext.summon; reducer.ts copyMachine, memory, Muster; ancients.ts)' },
    ],
    example: 'Xerox\'s Ancient of War with a 20/60 Core and a 5/30 minion: the fight starts with a copy of the 5/30.',
    currentBehaviour:
      'Conforms as of 2027-01-02. Before, a fight could copy the Core, and a copy made in the Shop vanished after the spell was spent. That random picks '
      + 'take the next minion, and that Reclaim and Crucible still bring the one Core back, are our reading, not yet confirmed by the owner.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/coreNoCopy.test.ts'], lastVerifiedAt: '2027-01-02' },
  },
];
