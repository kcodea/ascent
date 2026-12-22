import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { scanDirectCalls, isScannedSource } from './directCallScan';
import { DIRECT_CALL_SITES, DYNAMIC_CALL_SITES, directCallSites, directCallDefIds } from './directCalls';

// Warm the heavy imports here, on this hook's own timeout: an import inside a test body counts against that test's 5 s.
beforeAll(async () => {
  // One at a time: importing in parallel races a `vi.mock` factory, and the REAL module can slip through.
  await import('./primitives');
  await import('./fxDefs');
}, 60_000);

/**
 * THE guard that makes `directCalls.ts` a derivation rather than a list.
 *
 * The FX library shows a def as "played from code" on the strength of that file. If the file may drift from
 * the source, the library is back to lying — which is the bug the file was added to fix. So the scan is re-run
 * here against the REAL `packages/ui/src` on every `npm test`, and the snapshot must match it exactly. There
 * is no way to add a direct `playDef('…')` call and leave the library under-reporting: CI names the def.
 */

const UI_SRC = fileURLToPath(new URL('../', import.meta.url));

function readSources(): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const file = relative(UI_SRC, p).split(sep).join('/');
        if (isScannedSource(file)) out.push({ file, text: readFileSync(p, 'utf8') });
      }
    }
  };
  walk(UI_SRC);
  return out;
}

const scan = scanDirectCalls(readSources());

describe('scanDirectCalls', () => {
  it('reads an id off a single-line call', () => {
    const s = scanDirectCalls([{ file: 'A.tsx', text: "playDef('coins', anchors);" }]);
    expect(s.literals).toEqual({ coins: ['A.tsx'] });
    expect(s.dynamic).toEqual([]);
  });

  /**
   * THE case a line-at-a-time regex gets wrong. `strike-impact` — the melee smack, about the most-played
   * effect in the game — is fired from `choreo/channels/impact.ts` as a call whose id sits on its OWN line.
   * A scanner that only looked at the `playDef(` line would file it as unresolvable and the library would go
   * on showing it as inert, which is the precise defect being fixed.
   */
  it('reads an id that sits on the line after the open paren', () => {
    const s = scanDirectCalls([{ file: 'A.ts', text: "playDef(\n  'strike-impact',\n  anchors,\n);" }]);
    expect(s.literals).toEqual({ 'strike-impact': ['A.ts'] });
  });

  it('records a non-literal id as a dynamic site instead of guessing', () => {
    const s = scanDirectCalls([{ file: 'A.ts', text: 'const id = x;\nplayDef(id, anchors);' }]);
    expect(s.literals).toEqual({});
    expect(s.dynamic).toEqual([{ file: 'A.ts', line: 2 }]);
  });

  it('collects every file that plays the same def, de-duplicated and sorted', () => {
    const s = scanDirectCalls([
      { file: 'B.tsx', text: "playDef('coins', a); playDef('coins', b);" },
      { file: 'A.tsx', text: "playDef('coins', a);" },
    ]);
    expect(s.literals.coins).toEqual(['A.tsx', 'B.tsx']);
  });

  it('ignores files the scan deliberately excludes', () => {
    const s = scanDirectCalls([
      { file: 'fx/ui/Workbench.tsx', text: "playDef('coins', a);" },
      { file: 'fx/playDef.ts', text: "playDef('coins', a);" },
      { file: 'Recruit.test.tsx', text: "playDef('coins', a);" },
      { file: 'notes.md', text: "playDef('coins', a);" },
    ]);
    expect(s.literals).toEqual({});
  });
});

describe('isScannedSource', () => {
  it('takes ordinary UI sources', () => {
    expect(isScannedSource('Recruit.tsx')).toBe(true);
    expect(isScannedSource('choreo/channels/impact.ts')).toBe(true);
  });

  // The workbench plays whatever def the author clicked. Counting that would mark EVERY def as played by
  // code, which would destroy the distinction this whole mechanism exists to draw.
  it('rejects the workbench, playDef itself, this machinery, tests and non-sources', () => {
    expect(isScannedSource('fx/ui/Workbench.tsx')).toBe(false);
    expect(isScannedSource('fx/playDef.ts')).toBe(false);
    expect(isScannedSource('fx/directCallScan.ts')).toBe(false);
    expect(isScannedSource('fx/directCalls.ts')).toBe(false);
    expect(isScannedSource('catalog.test.ts')).toBe(false);
    expect(isScannedSource('styles.css')).toBe(false);
  });
});

describe('DIRECT_CALL_SITES is a derivation, not a list', () => {
  it('matches a fresh scan of packages/ui/src exactly', () => {
    expect(
      scan.literals,
      'packages/ui/src/fx/directCalls.ts is stale. Replace DIRECT_CALL_SITES with:\n' +
        JSON.stringify(scan.literals, null, 2),
    ).toEqual(DIRECT_CALL_SITES);
  });

  /**
   * The blind spot, pinned. A new `playDef(<expression>)` outside `score.ts` would be a def the library cannot
   * see and would go on calling inert — so it fails here and has to be dealt with (bind it, use a literal, or
   * document it) rather than quietly shrinking the coverage map.
   */
  it('accounts for every non-literal call site', () => {
    const counts: Record<string, number> = {};
    for (const s of scan.dynamic) counts[s.file] = (counts[s.file] ?? 0) + 1;
    expect(
      counts,
      `unaccounted dynamic playDef sites: ${scan.dynamic.map((s) => `${s.file}:${s.line}`).join(', ')}`,
    ).toEqual(DYNAMIC_CALL_SITES);
  });

  // Everything dynamic today is the binding path. If that stops being true the note the by-event lens prints
  // ("the rest is the binding path, already listed above") becomes false. THREE resolvers now — `score.ts`
  // for combat moments, `recruitCues.ts` for shop ones, and `runeTriggerFx.ts` for the HUD (a rune badge,
  // which the score cannot anchor to — see that file's header). Same path, three times, not a new kind of
  // caller: each resolves a binding and plays its `def`.
  it('has no dynamic call site outside the binding resolvers — plus one recorded exception', () => {
    // TWO exceptions, both the EQUIPMENT USE cue (2026-08-28): the def id is data on the Equipment rather than
    // a `bindings.json` row, so it resolves at the cue site instead of in a resolver. `Recruit.tsx` is the
    // real cue; `EquipFxTuner.tsx` is the tuner's test fire, which plays the SELECTED Equipment's def so both
    // cues can be timed rather than being hardwired to Bloodpot's.
    //
    // That is real debt, not a second pattern — an Equipment-use moment belongs in `recruitCues.ts`, and
    // moving it there retires BOTH lines and shrinks this back to the four resolvers. Listed so the exception
    // stays reviewable rather than silent.
    //
    // A THIRD of the same kind (2026-09-09): `buffFxRender.ts` picks a per-tribe `tendril-trail-<tribe>` from
    // the buffer's tribe — a data-resolved id (like a binding, keyed on tribe rather than a bindings.json row),
    // not a fourth caller pattern. Listed for the same reason.
    //
    // A FOURTH, and it is the EQUIPMENT USE cue again (2026-09-22, owner ruling "spiritbinder one beam per fire"):
    // `equipBeamCascade.ts` plays an Equipment's own `useFxId` once per fire for an Equipment flagged
    // `useFxTargetsBuffed`. The same data-resolved id as `Recruit.tsx`'s, split out so the cascade can be mounted
    // in a test; the same debt, and moving the moment into `recruitCues.ts` retires it with the other two.
    //
    // `fx/spellCastFx.ts` (2026-09-24) is NOT an exception: it is a binding RESOLVER (the spell's card-level
    // `spellCast` row via `spellCastFxFor`), the shared play every phase's cast path reaches — like `fx/statMilestone.ts`.
    // `choreo/channels/impact.ts` (2026-09-24) is likewise a RESOLVER: the melee hit's `attackHitMilestoneN` row.
    // `fx/wardGivenLaunch.ts` (2026-11-04) too: the giver's `wardGiven` row and the `shieldGain` row, via bindingFor.
    expect(Object.keys(DYNAMIC_CALL_SITES).sort()).toEqual(['EquipFxTuner.tsx', 'Recruit.tsx', 'buffFxRender.ts', 'choreo/buffWatcher.ts', 'choreo/channels/impact.ts', 'choreo/channels/wardFlights.ts', 'choreo/recruitCues.ts', 'choreo/score.ts', 'equipBeamCascade.ts', 'fx/executeGivenLaunch.ts', 'fx/keywordBeam.ts', 'fx/riseGivenLaunch.ts', 'fx/spellCastFx.ts', 'fx/statMilestone.ts', 'fx/wardGivenLaunch.ts', 'runeTriggerFx.ts', 'useCombatReplay.ts']);
  });

  // The seven migrated effects the library used to call inert, plus `ruby-gem-apply` — authored in the
  // workbench and wired to the Ruby-landed cue rather than migrated out of a `pixiFx` method, but reaching the
  // game the same way (two literal call sites: the shop cue in Recruit and the combat channel in score.ts) —
  // plus `watcher-pulse`, fired directly from `useCombatReplay.ts`'s trigger-medallion effect.
  it('finds every effect the game plays from code', () => {
    expect(directCallDefIds()).toEqual([
      // 'bloodpot' left this list on 2026-08-28: the tuner's use-test stopped naming it literally and now
      // plays whichever Equipment is selected, so it reaches the game only through the dynamic path.
      // 'board-wipe' left on 2026-08-29: the curtain moved above the FX canvas and the streak call was retired.
      // 'shop-buff-aura' left on 2026-09-02: the mid-combat Shop-buff bloom was removed (owner ask: every stock
      // buff cue is being replaced by an authored pixi effect); the number float carries the read now.
      'ale-bubbles',
      // 'amplified-slot' joined on 2026-09-22 and left on 2026-11-01: the Amplified glow is a CSS state on the slot now.
      // 'amplified-release' joined on 2026-11-01: two soft rings on the Equipment slot as an Amplified activation fires.
      'amplified-release',
      // 'ancient-pick-impact' joined on 2026-09-27: the Ancients pick's ring + sparks on the hero power (`ancients/ancientsSmoke.ts`).
      'ancient-pick-impact',
      // 'ancient-reveal-spark' joined on 2026-09-27: the Ancients reveal's spark (`ancients/ancientsSmoke.ts`).
      // ('ancient-slam' left the same day: the rise-and-slam reveal was retired for the spark reveal.)
      'ancient-reveal-spark',
      // 'ancient-slam-sparks' joined on 2026-09-26: the reveal slams' turbulent spark blast (`ancients/ancientsSmoke.ts`).
      'ancient-slam-sparks',
      'auctioneer-hp',
      // 'choose-one-both' left on 2026-10-22: the (Both) marker was remade as the card's own silhouette glow (`.bothglow`).
      'cia-hp', 'click-puff', 'coin', 'coins',
      // 'consume-pull' left on 2026-12-18: every Consume is the Shard Stream now (`shardStream/shardFx.ts`, code, not a def).
      // 'cursor-swap-burst' joined on 2026-11-28: the Reactive Cursor's swap burst (`reactiveCursor/cursorBurst.ts`).
      'cursor-swap-burst',
      'damage-burst', 'death-dissolve',
      // 'dice-land' joined on 2026-09-17: the landing burst of the shared 3D die (`DiceRoll.tsx`), fired at the anchor.
      'dice-land',
      // 'discover-arrive' / 'discover-glint' joined on 2026-09-25: the Discover entrance (`discoverEntrance/entrance.ts`),
      // the golden dust under each arriving option and the glints over its face.
      'discover-arrive', 'discover-glint',
      // 'down-rank' joined on 2026-09-21: the owner-authored demotion hit on the post-game rank screen (`rank/rankTimeline.ts`),
      // the down twin of `rank-up` — fired for both demotion kinds (division and medal).
      'down-rank',
      // 'duos-pass-arrive' / 'duos-pass-send' joined on 2026-10-26: the Duos pass streams (`versus/passLob.ts`), out of the
      // released card into the teammate portrait and out of the portrait into the hand slot (R-DUOS-PASS-05).
      'duos-pass-arrive', 'duos-pass-send',
      'equipment-spark', 'equipment-used-up',
      // 'final-countdown-tick' joined on 2026-10-07: the owner-authored burst from the shop timer's digits on each of
      // the last five seconds (`ShopTimer` in Recruit.tsx), replacing the CSS gold flash.
      'final-countdown-tick',
      // 'hand-buff' joined on 2026-09-15: the owner-authored hand-card buff cue, fired from `handBuffFx.ts`
      // (replacing the CSS spell-buff grow/shrink + mote blast, which never reached the def pipeline).
      // 'ruby-bounce' + 'spell-bounce' joined on 2026-09-15: the cross-target re-cast ribbon, fired from the `bounceFx`
      // watcher in `Recruit.tsx` (shop) and the `bounceFx` channel in `choreo/score.ts` (combat).
      'freeze-blast',
      // 'freeze-break' joined on 2026-10-27: the owner-authored ice shatter off each frozen shop card when the player
      // unfreezes the tavern (`FreezeButton.tsx`).
      'freeze-break',
      // 'funeral-on-loan' joined on 2026-10-13: the owner-authored On Loan smoke, a looping play that follows a
      // Funeral on Loan hand card (`useOnLoanFx.ts`).
      'funeral-on-loan',
      // 'gild-trail' joined on 2026-09-24: the owner's gild redesign — one play per consumed copy, from where it stood
      // into the new gilded card (`gildTrail.ts`), replacing plateGild's hand-written centre-screen fuse.
      'gild-trail',
      // 'gold-fuse-break' joined on 2026-11-01: the Gold Fuse break on the shop timer plaque (`goldFuseBreak.ts`).
      'gold-fuse-break',
      // 'good-luck-intro' joined on 2026-09-24: the spark burst of the game-start "Good Luck" intro (`goodLuck/GoodLuckIntro.tsx`).
      'good-luck-intro',
      // 'ground-slam' joined on 2026-10-21: the Versus room's VS slam, on the entrance and when the second fighter sits
      // (`versus/VersusRoom.tsx`).
      'ground-slam',
      'hand-buff', 'hero-power-spark', 'hero-power-target',
      // 'immune-shield-*' joined on 2026-10-18: the immune-while-attacking shield's formation, deflect and dissipate
      // plays, fired from the lunge's wind-up / contact / settle anchors (`choreo/channels/immuneShield.ts`).
      'immune-shield-deflect', 'immune-shield-dissipate', 'immune-shield-form',
      'impact-dust', 'landing-dust',
      // 'lasso' joined on 2026-09-22: the owner-authored Shop-steal rope, fired from `Recruit.tsx` for all four
      // steal sources (the Lasso spell, Rope Wrangler, Whiplass-o, Rune of Lassoing).
      'lasso',
      // 'lobby-knockout' joined on 2026-10-02: the lobby rail's knockout smoke over a fallen seat's row (`lobbyKnockoutFx.ts`).
      'lobby-knockout',
      // 'rank-up' joined on 2026-09-20: the owner-authored promotion hit on the post-game rank screen (`rank/rankTimeline.ts`).
      'rank-up',
      // 'rebirth-flame' joined on 2026-09-25: the Rebirth keyword's one-shot flame on a real rebirth (`choreo/channels/aura.ts`).
      'rebirth-flame',
      // 'resilient-ward-shatter' joined on 2026-09-26: a Resilient Ward's first hit, fired from `choreo/channels/aura.ts`.
      'resilient-ward-shatter',
      'ruby-bounce', 'ruby-buff', 'ruby-buff-attack', 'ruby-buff-health', 'ruby-gem-apply', // 'ruby-buff' joined 2026-11-10: rides the Ruby power number (replaced pixiFx.rubyPower)
      // 'tendril-trail' joined on 2026-09-02: the owner-authored buff-other ribbon, fired from `buffFxRender.ts`.
      // 'shop-buff-purple' joined the same day and left 2026-12-21: a Shop buff in a fight is `shopStir/fightFx.ts` now (R-SHOP-STIR-02).
      // 'ward-lost-blast' joined on 2026-09-09: the owner-authored Ward-loss burst, fired from `choreo/channels/aura.ts`.
      // 'starform-pull' joined on 2026-09-12: the owner-authored Starform consume / collapse pull, fired from `Recruit.tsx`.
      // 'starform-create' joined on 2026-09-14: the owner-authored Starform creation cue, fired from `Recruit.tsx`.
      // 'rune-cast-flourish' + 'rune-cast-mote' joined on 2026-09-24: the rune cast flourish (the glyph flash on a
      // casting rune's node, and the mote it sends out), fired from `fx/runeCastFlourish.ts` for every rune cast.
      // 'rune-buff-trail' joined on 2026-11-13: the one generic buff trail (`buffFxRender.ts`), replacing 'tendril-trail'.
      'rune-buff-trail', 'rune-buff-unit', 'rune-cast-flourish', 'rune-cast-mote', 'rune-select-implosion', 'rune-slot-break',
      // 'runeforge-embers' / 'runeforge-epic-flare' / 'runeforge-land-dust' joined on 2026-09-24: the Runeforge entrance
      // (`runeforgeEntrance/entrance.ts`): embers as the forge opens, the Epic flare, and the dust under each landing tablet.
      'runeforge-embers', 'runeforge-epic-flare', 'runeforge-land-dust', 'self-buff-burst',
      // 'sfx-execute-applied' + 'sfx-execute-slice' joined on 2026-11-12: the On Execute given sounds (`fx/executeGivenLaunch.ts`).
      'sfx-execute-applied', 'sfx-execute-slice',
      // 'sfx-rise-applied' + 'sfx-rise-wisp' joined on 2026-11-12: the On Rise given sounds (`fx/riseGivenLaunch.ts`).
      'sfx-rise-applied', 'sfx-rise-wisp',
      'shop-tier-up', 'skip-sparks',
      // The five joined on 2026-12-22: the magic over a helpful Refresh (Smart Refreshes), fired from `helpfulRefreshFx.ts`.
      'smart-refresh-comet', 'smart-refresh-glow', 'smart-refresh-sweep', 'smart-refresh-touch', 'smart-refresh-wake', 'spell-bounce', 'starform-create', 'starform-pull', 'strike-impact',
      // 'tallyanimation1' left on 2026-09-28: Classic's centre tally was replaced by the shared damage formation (DOM).
      // 'tendril-trail-spirit' joined on 2026-09-17: the Spirit ribbon fires by literal id so its hits can be staggered.
      'tendril-trail-spirit',
      // 'test-ascent-frame-attack' / '…-health' joined on 2026-09-19: the owner-authored persistent milestone
      // badge effects, fired by literal id per stat from `fx/milestoneBadgeFx.ts` for a unit at the ≥5000 tier.
      'test-ascent-frame-attack', 'test-ascent-frame-health',
      // 'undead-aura-buff' joined on 2026-09-16: the owner-authored Undead Aura surge, fired on every rise of the run-wide
      // Undead Aura from `Recruit.tsx` (shop) and `useCombatReplay.ts` (combat).
      'undead-aura-buff', 'ward-lost-blast', 'watcher-pulse',
    ]);
  });

  // 30s, not vitest's 5s default: this imports every primitive and every FX def, which takes ~3.3s alone on a dev box and
  // passed 5s on loaded CI shards (2026-10-18: it failed main twice and blocked every PR's `verify`).
  it('names every def it lists as one that actually exists', async () => {
    await import('./primitives');
    const { listDefs } = await import('./fxDefs');
    const known = new Set(listDefs().map((d) => d.id));
    const missing = directCallDefIds().filter((id) => !known.has(id));
    expect(missing, `code plays defs that do not exist: ${missing.join(', ')}`).toEqual([]);
  }, 30_000);
});

describe('directCallSites', () => {
  it('returns the files for a def played from code', () => {
    expect(directCallSites('strike-impact')).toEqual(['choreo/channels/impact.ts']);
  });

  it('returns an empty array — never undefined — for a def nothing calls', () => {
    expect(directCallSites('burst-thin-trail')).toEqual([]);
  });
});
