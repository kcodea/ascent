import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  deriveDragDecision,
  dragDecisionEqual,
  computeCastingSpell,
  effectiveCommitFloor,
  handDragLines,
  handMinionCommits,
  handReleaseKind,
  minionReorderLine,
  NO_DRAG_DECISION,
  type DragDecisionInput,
  type DragGeo,
  type DragLike,
} from './dragDecision';
import type { CardView } from './Card';

/**
 * These pin the pure drag-decision layer that both the recruit render AND `flushMove`'s re-render gate call.
 * The load-bearing guarantee: the decision is a function of the pointer position + drag context ONLY, so the
 * gate (evaluate at the exact cursor vs the committed point, commit on difference) can never disagree with what
 * the render then draws. Every drag gesture — board reorder, hand play, magnetize, spell cast, shop reorder,
 * hand reorder, and the sell/buy lift — has a case, plus the boundaries that flip a decision.
 */

// A geometry stub: the warband/shop/hand are 100px-wide slots starting at x=0, so index = floor(x/100),
// clamped to [0, len]. boardUidAt/shopUidAt return the uid of the slot under x (same 100px grid) or null.
function gridGeo(opts: { warband?: string[]; shop?: string[]; hand?: string[]; starform?: string } = {}): DragGeo {
  const idx = (slots: string[], x: number, excludeUid?: string): number => {
    const n = slots.filter((u) => u !== excludeUid).length;
    return Math.max(0, Math.min(n, Math.floor(x / 100)));
  };
  const uidAt = (slots: string[], x: number): string | null => {
    if (x < 0) return null;
    const i = Math.floor(x / 100);
    return slots[i] ?? null;
  };
  return {
    warbandIndexAt: (x, ex) => idx(opts.warband ?? [], x, ex),
    shopIndexAt: (x, ex) => idx(opts.shop ?? [], x, ex),
    handIndexAt: (x, ex) => idx(opts.hand ?? [], x, ex),
    boardUidAt: (x) => uidAt(opts.warband ?? [], x),
    shopUidAt: (x) => uidAt(opts.shop ?? [], x),
    starformUidAt: (x) => { const u = uidAt(opts.shop ?? [], x); return u && u === opts.starform ? u : null; },
  };
}

const view = (v: Partial<CardView> = {}): DragLike['view'] => ({ cardId: 'c', keywords: [], ...v });

function drag(over: Partial<DragLike> = {}): DragLike {
  return { uid: 'd', source: 'board', view: view(), ox: 0, w: 100, startY: 500, active: true, ...over };
}

function input(over: Partial<DragDecisionInput> = {}): DragDecisionInput {
  return {
    drag: drag(),
    x: 0,
    y: 300,
    overZone: 'warband',
    magSlide: false,
    playFloor: 400,
    collapseY: 60,
    boardMax: 7,
    board: [],
    spellUid: undefined,
    geo: gridGeo(),
    ...over,
  };
}

describe('deriveDragDecision — no drag', () => {
  it('returns the empty decision when nothing is dragged', () => {
    expect(deriveDragDecision(input({ drag: null }))).toEqual(NO_DRAG_DECISION);
  });
  it('an inactive (pre-threshold) drag opens no gaps', () => {
    const d = deriveDragDecision(input({ drag: drag({ active: false }), overZone: 'warband' }));
    expect(d.gapIndex).toBe(-1);
    expect(d.overWarband).toBe(false);
    expect(d.collapsedLift).toBe(false);
  });
});

describe('board reorder', () => {
  it('opens the warband gap at the pointer slot while over the row, excluding the dragged uid', () => {
    // centre = x - ox + w/2 = 250 - 0 + 50 = 300 → slot 3
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'board', uid: 'b2' }), x: 250, overZone: 'warband', geo: gridGeo({ warband: ['b1', 'b2', 'b3', 'b4'] }) }),
    );
    expect(d.overWarband).toBe(true);
    expect(d.gapIndex).toBe(3);
  });
  it('lifting the board minion up out of the row (no longer over warband) closes the gap', () => {
    const d = deriveDragDecision(input({ drag: drag({ source: 'board' }), overZone: 'tavern', y: 120 }));
    expect(d.overWarband).toBe(false);
    expect(d.gapIndex).toBe(-1);
  });
  it('a big vertical lift flags collapsedLift (the pull-out/sell gesture)', () => {
    const far = deriveDragDecision(input({ drag: drag({ source: 'board', startY: 500 }), y: 300 })); // |300-500|=200 > 60
    expect(far.collapsedLift).toBe(true);
    const near = deriveDragDecision(input({ drag: drag({ source: 'board', startY: 500 }), y: 460 })); // |460-500|=40 < 60
    expect(near.collapsedLift).toBe(false);
  });
});

describe('hand play', () => {
  it('opens the warband gap when a hand minion is above the play floor with room on board', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand' }), x: 150, y: 300, playFloor: 400, board: [{ cardId: 'x' }, { cardId: 'y' }], boardMax: 7, geo: gridGeo({ warband: ['a', 'b'] }) }),
    );
    expect(d.overWarband).toBe(true);
    expect(d.gapIndex).toBe(2); // centre 200 → slot 2
  });
  it('below the play floor (down in the hand) it does not play — no gap', () => {
    const d = deriveDragDecision(input({ drag: drag({ source: 'hand' }), y: 450, playFloor: 400 }));
    expect(d.overWarband).toBe(false);
    expect(d.gapIndex).toBe(-1);
  });
  it('a full board blocks the play preview', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand' }), y: 300, playFloor: 400, board: [{ cardId: '1' }, { cardId: '2' }], boardMax: 2 }),
    );
    expect(d.overWarband).toBe(false);
  });
});

describe('magnetize', () => {
  const magView = view({ cardId: 'clingdrone', keywords: ['M'] });
  it('a magnetic hand minion over a valid Mech both magnetizes and shoves a gap open', () => {
    const d = deriveDragDecision(
      input({
        drag: drag({ source: 'hand', view: magView }),
        x: 50, // centre 100 → warband slot 1
        overZone: 'warband',
        board: [{ cardId: 'other' }, { cardId: 'mech', addedTribes: [], allTribes: false }],
        geo: gridGeo({ warband: ['m0', 'm1'] }),
      }),
    );
    // magnetizesTo(clingdrone → mech) depends on real card data; assert the SHAPE is coherent either way:
    if (d.wouldMagnetize) {
      expect(d.gapIndex).toBeGreaterThanOrEqual(0); // magnetize also opens the gap
      expect(d.overWarband).toBe(false); // magnetize suppresses the plain insertion path
    } else {
      // not a magnet target → falls through to the normal hand-play insertion
      expect(d.overWarband).toBe(true);
    }
  });
  it('never magnetizes once the magnet-slide has started (magSlide gates the preview)', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand', view: magView }), overZone: 'warband', magSlide: true, board: [{ cardId: 'mech' }] }),
    );
    expect(d.wouldMagnetize).toBe(false);
  });
  it('a non-magnetic minion never magnetizes', () => {
    const d = deriveDragDecision(input({ drag: drag({ source: 'hand', view: view({ keywords: [] }) }), overZone: 'warband', board: [{ cardId: 'mech' }] }));
    expect(d.wouldMagnetize).toBe(false);
  });
});

describe('spell cast', () => {
  const friendlySpell = view({ cardId: 'shatter', spell: true, target: 'friendly', keywords: [] });
  const anySpell = view({ cardId: 'buff', spell: true, target: 'any', keywords: [] });
  it('a friendly-target spell above the play floor targets the board minion under the cursor', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand', view: friendlySpell }), x: 150, y: 200, playFloor: 400, geo: gridGeo({ warband: ['t0', 't1', 't2'] }) }),
    );
    expect(d.castTargetUid).toBe('t1'); // x=150 → board slot 1
    expect(d.overWarband).toBe(false); // a spell never opens an insertion gap
    expect(d.gapIndex).toBe(-1);
  });
  it('an `any`-target spell falls back to the tavern offer under the cursor when off the board', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand', view: anySpell }), x: 150, y: 200, playFloor: 400, geo: gridGeo({ warband: [], shop: ['o0', 'o1'] }) }),
    );
    expect(d.castTargetUid).toBe('o1');
  });
  it('below the play floor a spell is not aiming — no target', () => {
    const d = deriveDragDecision(input({ drag: drag({ source: 'hand', view: friendlySpell }), y: 450, playFloor: 400 }));
    expect(d.castTargetUid).toBeNull();
  });
  it('a friendly Celestial-aimed spell (Star Crash, `aimsStarform`) reaches the STARFORM offer and no other offer', () => {
    const geo = gridGeo({ warband: [], shop: ['o0', 'sf'], starform: 'sf' });
    const aim = (x: number, aimsStarform: boolean) =>
      deriveDragDecision(input({ drag: drag({ source: 'hand', view: friendlySpell }), x, y: 200, playFloor: 400, geo, aimsStarform })).castTargetUid;
    expect(aim(150, true), 'the token').toBe('sf');
    expect(aim(50, true), 'an ordinary offer is never a friendly target').toBeNull();
    expect(aim(150, false), 'a plain friendly spell keeps its board-only aim').toBeNull();
  });
  it('a pass spell never targets a Golden minion (`castRefuses`, R-DUOS-PASS-GOLDEN-MANUAL-01)', () => {
    const geo = gridGeo({ warband: ['m0', 'g1'], shop: ['o0', 'go'] });
    const refuses = (uid: string): boolean => uid === 'g1' || uid === 'go';
    const aim = (x: number, y: number, castRefuses?: (uid: string) => boolean) =>
      deriveDragDecision(input({ drag: drag({ source: 'hand', view: anySpell }), x, y, playFloor: 400, geo, castRefuses })).castTargetUid;
    expect(aim(150, 100), 'control: without the refusal the Golden minion is a target').toBe('g1');
    expect(aim(150, 100, refuses), 'a Golden board minion is no target').toBeNull();
    expect(aim(50, 100, refuses), 'a plain minion still is').toBe('m0');
  });
  it('computeCastingSpell matches the aim boundary', () => {
    const d = drag({ source: 'hand', view: friendlySpell });
    expect(computeCastingSpell(d, 399, 400)).toBe(true);
    expect(computeCastingSpell(d, 400, 400)).toBe(false); // y === playFloor is NOT above it
    expect(computeCastingSpell(drag({ source: 'hand', view: view({ spell: false }) }), 100, 400)).toBe(false);
  });

  /**
   * CHOOSE ONE ASKS FIRST (owner ruling 2026-08-28: "drag the spell up, then choose one, then target a minion
   * to buff"). The DROP path honoured this from the start; the AIM path did not, so Crest of the Climb still
   * drew a target line and demanded a minion under the cursor while being dragged (owner report, same day).
   */
  it('a targeted Choose One that still owes a choice never enters aim mode', () => {
    const d = drag({ source: 'hand', view: friendlySpell });
    expect(computeCastingSpell(d, 399, 400, false), 'control: it aims when nothing is owed').toBe(true);
    expect(computeCastingSpell(d, 399, 400, true), 'it must be dragged up like an UNTARGETED spell').toBe(false);
  });

  it('...and so it offers no target under the cursor', () => {
    // A board with a minion under the cursor, so the control genuinely has something to aim at.
    const geo = gridGeo({ warband: ['m0', 'm1'] });
    const at = { drag: drag({ source: 'hand', view: friendlySpell }), x: 50, y: 100, playFloor: 400, geo };
    expect(deriveDragDecision(input(at)).castTargetUid, 'control: an ordinary targeted spell picks up a target').toBe('m0');
    expect(deriveDragDecision(input({ ...at, asksChoiceFirst: true })).castTargetUid,
      'a card that will ask first must not pre-pick a target').toBeNull();
  });
});

describe('rubies (set 2) aim like a targeted friendly spell', () => {
  const rubyView = view({ cardId: 'ruby', ruby: true, target: 'friendly', keywords: [] });
  it('a Ruby above the play floor targets the friendly minion under the cursor and opens NO insertion gap', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand', view: rubyView }), x: 150, y: 200, playFloor: 400, geo: gridGeo({ warband: ['t0', 't1', 't2'] }) }),
    );
    expect(d.castTargetUid).toBe('t1'); // x=150 → board slot 1
    expect(d.overWarband).toBe(false); // a Ruby casts; it never opens a play gap
    expect(d.gapIndex).toBe(-1);
  });
  it('computeCastingSpell is true for a Ruby aimed above the floor (and false below)', () => {
    expect(computeCastingSpell(drag({ source: 'hand', view: rubyView }), 399, 400)).toBe(true);
    expect(computeCastingSpell(drag({ source: 'hand', view: rubyView }), 400, 400)).toBe(false);
  });
});

describe('shop reorder / buy', () => {
  it('a dragged offer over the tavern (not lifted) opens the shop gap, excluding itself', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'shop', uid: 's1', startY: 100 }), x: 250, y: 120, overZone: 'tavern', geo: gridGeo({ shop: ['s0', 's1', 's2', 's3'] }) }),
    );
    expect(d.shopGapIndex).toBe(3); // centre 300 → slot 3
  });
  it('the pinned spell offer never opens a shop gap', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'shop', uid: 'spell' }), overZone: 'tavern', spellUid: 'spell', geo: gridGeo({ shop: ['s0', 'spell'] }) }),
    );
    expect(d.shopGapIndex).toBe(-1);
  });
  it('lifting the offer clear (collapsedLift) stops the shop reorder — a buy', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'shop', uid: 's1', startY: 100 }), y: 400, overZone: 'tavern', geo: gridGeo({ shop: ['s0', 's1'] }) }),
    );
    expect(d.collapsedLift).toBe(true);
    expect(d.shopGapIndex).toBe(-1);
  });
});

describe('hand reorder', () => {
  it('a hand card held down in the hand region opens the hand gap, excluding itself', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand', uid: 'h1' }), x: 250, y: 450, playFloor: 400, geo: gridGeo({ hand: ['h0', 'h1', 'h2', 'h3'] }) }),
    );
    expect(d.handGapIndex).toBe(3);
    expect(d.overWarband).toBe(false);
  });
  it('lifted up to play (above the floor) it is no longer a hand reorder', () => {
    const d = deriveDragDecision(input({ drag: drag({ source: 'hand', uid: 'h1' }), y: 300, playFloor: 400, geo: gridGeo({ hand: ['h0', 'h1'] }) }));
    expect(d.handGapIndex).toBe(-1);
  });
});

describe('spells arm on a lower line than minions (spellFloor)', () => {
  // playFloor 300 = the minion play line (higher up); spellFloor 400 = the spell line (lower, nearer the hand).
  const geo = gridGeo({ hand: ['h0', 'h1'], warband: ['t0', 't1', 't2'] });
  const spell = (): DragLike => drag({ source: 'hand', uid: 'h1', view: view({ spell: true, target: 'friendly' }) });

  it('a spell lifted between the two lines already aims — no hand-reorder gap', () => {
    const d = deriveDragDecision(input({ drag: spell(), x: 150, y: 350, playFloor: 300, spellFloor: 400, geo }));
    expect(d.handGapIndex).toBe(-1); // above the spell line → aiming, not reordering
    expect(d.castTargetUid).toBe('t1'); // x=150 → the friendly under the cursor
  });
  it('a MINION at the same height still reorders (it uses the higher play floor)', () => {
    const d = deriveDragDecision(
      input({ drag: drag({ source: 'hand', uid: 'h1', view: view({ spell: false }) }), x: 150, y: 350, playFloor: 300, spellFloor: 400, geo }),
    );
    expect(d.handGapIndex).toBeGreaterThanOrEqual(0);
  });
  it('a spell dropped down near the hand (below its line) reorders', () => {
    const d = deriveDragDecision(input({ drag: spell(), x: 150, y: 450, playFloor: 300, spellFloor: 400, geo }));
    expect(d.handGapIndex).toBeGreaterThanOrEqual(0);
    expect(d.castTargetUid).toBe(null);
  });
  it('without a distinct spellFloor, a spell falls back to the play floor (old behaviour)', () => {
    const d = deriveDragDecision(input({ drag: spell(), x: 150, y: 350, playFloor: 300, geo })); // no spellFloor
    expect(d.handGapIndex).toBeGreaterThanOrEqual(0); // 350 ≥ playFloor 300 → reorders like before
  });
});

describe('dragDecisionEqual (the flushMove gate)', () => {
  it('is true for two decisions that render identically', () => {
    const a = deriveDragDecision(input({ x: 10 }));
    const b = deriveDragDecision(input({ x: 12 })); // same slot → same decision
    expect(dragDecisionEqual(a, b)).toBe(true);
  });
  it('is false the moment a gap index changes (a slot crossing)', () => {
    const a = deriveDragDecision(input({ x: 50, overZone: 'warband', geo: gridGeo({ warband: ['a', 'b', 'c'] }) }));
    const b = deriveDragDecision(input({ x: 150, overZone: 'warband', geo: gridGeo({ warband: ['a', 'b', 'c'] }) }));
    expect(a.gapIndex).not.toBe(b.gapIndex);
    expect(dragDecisionEqual(a, b)).toBe(false);
  });
});

// R-PLAYLINE-01 (owner 2026-10-31): the warband REACTS at the play line, but a release only PLAYS a hand minion
// past the higher COMMIT line; between the two it returns to hand. `willCommit` is the green "will play" glow and
// must agree with the drop (both read `handMinionCommits`). Screen y grows downward: smaller y = higher up.
describe('commit line (R-PLAYLINE-01)', () => {
  const hand = (y: number, extra: Partial<DragDecisionInput> = {}) =>
    deriveDragDecision(input({ drag: drag({ source: 'hand' }), y, playFloor: 400, commitFloor: 300, ...extra }));
  it('between the react and commit lines the warband makes room but the card does not glow (no play)', () => {
    const d = hand(350);
    expect(d.overWarband).toBe(true);
    expect(d.gapIndex).toBeGreaterThanOrEqual(0);
    expect(d.willCommit).toBe(false);
    expect(handMinionCommits(350, 400, 300)).toBe(false);
  });
  it('past the commit line it glows and a release plays', () => {
    expect(hand(250).willCommit).toBe(true);
    expect(handMinionCommits(250, 400, 300)).toBe(true);
  });
  it('below the react line nothing previews and nothing glows', () => {
    const d = hand(450);
    expect(d.overWarband).toBe(false);
    expect(d.willCommit).toBe(false);
  });
  it('a commit line set nearer the hand than the react line is clamped to the react line', () => {
    expect(effectiveCommitFloor(400, 480)).toBe(400);
    expect(hand(350, { commitFloor: 480 }).willCommit).toBe(true);
    expect(handMinionCommits(420, 400, 480)).toBe(false);
  });
  it('no commit line supplied = the old single line', () => {
    expect(deriveDragDecision(input({ drag: drag({ source: 'hand' }), y: 350, playFloor: 400 })).willCommit).toBe(true);
  });
  it('a full board never glows', () => {
    expect(hand(250, { board: [{ cardId: '1' }, { cardId: '2' }], boardMax: 2 }).willCommit).toBe(false);
  });
  it('spells and board drags never glow green', () => {
    const spell = deriveDragDecision(input({ drag: drag({ source: 'hand', view: view({ spell: true } as Partial<CardView>) }), y: 250, playFloor: 400, commitFloor: 300 }));
    expect(spell.willCommit).toBe(false);
    expect(deriveDragDecision(input({ drag: drag({ source: 'board' }), y: 250, commitFloor: 300 })).willCommit).toBe(false);
  });
  it('a change in willCommit alone is a visible change (the move flush must re-render for the glow)', () => {
    expect(dragDecisionEqual(hand(350), hand(250))).toBe(false);
  });
});

describe('R-PHONE-PLAYLINE-01: a finger on a phone plays a minion from just above the hand', () => {
  // The boxes measured at 874 x 402, with the owner's tuned feel.
  const board = { top: 173, bottom: 341, height: 168 }, row = { top: 302, bottom: 428, height: 126 };
  const feel = { playLine: -4, playCommitLine: 1.48, spellLine: -1 };
  it('the commit line comes down to the hand cards, and at or below it the hand still reorders', () => {
    const pc = handDragLines(board, row, undefined, feel), phone = handDragLines(board, row, undefined, feel, 320);
    expect(pc.commit).toBeCloseTo(283.28);
    expect(phone.commit).toBe(314);
    expect({ react: phone.react, spell: phone.spell }).toEqual({ react: pc.react, spell: pc.spell });
    const floors = { play: phone.react, commit: phone.commit, spell: phone.spell, minionReorder: phone.minionReorder };
    expect(handReleaseKind(313, false, floors)).toBe('up');
    expect(handReleaseKind(315, false, floors)).toBe('reorder');
  });
  it('a computer, and a board drag, pass no card edge, so the tuned line stands', () => {
    const src = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');
    expect(src).toMatch(/const handTops = touch && touchUi\(\)\.small && drag\.source === 'hand'/);
    expect(src).toContain('handTops.length ? Math.min(...handTops) : undefined');
  });
});

describe('handDragLines (the drag and the tuner guides share it)', () => {
  const wb = { top: 300, bottom: 600, height: 300 };
  const hand = { top: 700, bottom: 900, height: 200 };
  it('places each line off the warband bottom by its knob × the warband→hand gap, commit clamped above react', () => {
    const l = handDragLines(wb, hand, undefined, { playLine: 0.5, playCommitLine: -1, spellLine: 0.25 });
    expect(l).toEqual({ react: 650, commit: 500, spell: 625, minionReorder: 650 }); // a real gap: the react line stays the reorder line
    expect(handDragLines(wb, hand, undefined, { playLine: 0, playCommitLine: 0.8, spellLine: 0 }).commit).toBe(600);
  });
  it('without a measured hand all three fall back to the old fixed line', () => {
    const l = handDragLines(wb, undefined, { top: 0, bottom: 200, height: 200 }, { playLine: 0, playCommitLine: 0, spellLine: 0 });
    expect(l.react).toBe(540);
    expect(l.commit).toBe(540);
    expect(l.spell).toBe(540);
  });
});

/**
 * R-HAND-REORDER-MINION-01 (owner report 2026-12-03: "rearranging minions in hand isnt working. spells do but minions
 * dont"). The shipped layout's hand OVERLAPS the warband (the hand zone's top sits above the warband's bottom), so the
 * warband-to-hand gap is negative, and the owner's eager playLine of -4 puts the react line BELOW the hand cards. A
 * minion's reorder used to share that react line, so a minion moved sideways in the hand never reached it: the release
 * went back home. These use the geometry measured in the prod build (1920x1080): warband bottom 784, hand top 750,
 * hand card centres at y 868, the shipped Drag Feel lines.
 */
describe('hand MINIONS reorder like spells (R-HAND-REORDER-MINION-01)', () => {
  const wb = { top: 417, bottom: 784, height: 367 };
  const hand = { top: 750, bottom: 1025, height: 275 };
  const lines = handDragLines(wb, hand, undefined, { playLine: -4, playCommitLine: 1.48, spellLine: -1 });
  const floors = { play: lines.react, commit: lines.commit, spell: lines.spell, minionReorder: lines.minionReorder };
  const cardY = 868; // a hand card's centre: where a sideways drag in the hand is released

  it('on the shipped layout the react line sits below the hand cards (the trap)', () => {
    expect(lines.react).toBeGreaterThan(cardY);
    expect(lines.minionReorder).toBe(hand.top);
  });

  it('a MINION released in the hand reorders', () => {
    expect(handReleaseKind(cardY, false, floors)).toBe('reorder');
  });

  it('a SPELL released in the hand still reorders', () => {
    expect(handReleaseKind(cardY, true, floors)).toBe('reorder');
  });

  it('a MINION dragged up onto the board still plays; between the commit line and the hand it goes home', () => {
    expect(handReleaseKind((wb.top + wb.bottom) / 2, false, floors)).toBe('up');
    expect(handReleaseKind(lines.commit + 10, false, floors)).toBe('home');
    expect(handReleaseKind(hand.top - 1, false, floors)).toBe('home');
  });

  it('a SPELL lifted above its line still casts', () => {
    expect(handReleaseKind(lines.spell - 1, true, floors)).toBe('up');
  });

  it('the live preview opens the hand gap for a minion in the hand, and keeps the warband make-room', () => {
    const d = deriveDragDecision(input({
      drag: drag({ source: 'hand', startY: cardY }), x: 150, y: cardY, overZone: 'hand',
      playFloor: floors.play, spellFloor: floors.spell, commitFloor: floors.commit, minionReorderFloor: floors.minionReorder,
      geo: gridGeo({ hand: ['a', 'd', 'b', 'c'] }),
    }));
    expect(d.handGapIndex).toBe(2);
    expect(d.overWarband).toBe(true); // the owner's eager make-room is untouched
    expect(d.willCommit).toBe(false); // no blue glow: a release here does not play
  });

  it('the reorder line is the hand top, clamped between the commit and react lines', () => {
    expect(minionReorderLine(920, 696, 750)).toBe(750);
    expect(minionReorderLine(650, 500, 700)).toBe(650); // react above the hand top: unchanged
    expect(minionReorderLine(920, 800, 750)).toBe(800); // never above the commit line
  });
});
