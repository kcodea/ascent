import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every `playDef(...)` call that fires AT A UNIT must hand over that unit's uid.
 *
 * This guard exists because the same defect shipped three times in one day. A `react` layer animates a
 * card's DOM, so it needs `uids` — but a Pixi layer doesn't, so a call site that forgets them looks
 * completely fine and keeps working. The effect still plays; it just plays on nobody (or, before the
 * fallback was removed, on the leftmost minion). Nothing throws, nothing fails, and the symptom shows up
 * as "the wrong card reacted" three modules away from the cause.
 *
 * Grepping by hand missed `Recruit.tsx` twice — once to a truncated `head -10`. So the scan is a test.
 *
 * The rule: a call passing `uids` is fine, and a call in `UNIT_LESS` is fine. Anything else fails, and the
 * fix is either to pass the uid or to add the site here WITH a reason. Adding a line to `UNIT_LESS` is
 * deliberately a reviewable diff — that is the whole mechanism.
 */

const UI_SRC = join(__dirname, '..');

/** Call sites that genuinely have no unit — the FX plays at a cursor, a button, or a HUD box. A react layer
 *  bound into one of these defs would correctly do nothing, because there is no card for it to be about. */
const UNIT_LESS: { file: string; id: string; why: string }[] = [
  { file: 'Recruit.tsx', id: 'undead-aura-buff', why: 'the owner-authored Undead Aura SURGE — a run-wide aura rising, camera-anchored over the whole board (its def has no source/target parts); the bodies it buffs keep their own tendrils' },
  { file: 'useCombatReplay.ts', id: 'undead-aura-buff', why: 'the same run-wide surge on the `tribeAura` beat mid-combat — board-wide, camera-anchored, no unit subject' },
  { file: 'mateReadySlam.ts', id: 'rune-select-implosion', why: 'plays on the Duos teammate RAIL slice (their readying-up slam, R-DUOS-MATE-READY-01), not at a board unit' },
  { file: 'runeCastFlourish.ts', id: 'rune-cast-flourish', why: 'plays on a RUNE badge on the HUD rail (the node of the casting rune), not at a board unit' },
  { file: 'runeCastFlourish.ts', id: 'rune-cast-mote', why: 'flies from a RUNE badge on the HUD rail to a screen point (where the single effect of the spell lands), not at a unit' },
  { file: 'helpfulRefreshFx.ts', id: 'smart-refresh-wake', why: 'plays on the Smart Refreshes badge on the HUD rail, not at a unit' },
  { file: 'helpfulRefreshFx.ts', id: 'smart-refresh-comet', why: 'flies from the rune badge to the Shop row, between screen points and not at a unit' },
  { file: 'refreshWarble.ts', id: 'smart-refresh-wake', why: 'the warble trial of the same: plays on the Smart Refreshes badge, not at a unit' },
  { file: 'refreshWarble.ts', id: 'smart-refresh-comet', why: 'the warble trial of the same: flies from the badge to the Shop row, between screen points' },
  { file: 'helpfulRefreshFx.ts', id: 'smart-refresh-sweep', why: 'crosses the whole Shop row, end to end, not at a unit' },
  { file: 'Recruit.tsx', id: 'click-puff', why: 'fires at the cursor' },
  { file: 'cursorBurst.ts', id: 'cursor-swap-burst', why: 'the Reactive Cursor swap burst (owner 2026-11-28): fires at the cursor when it changes to a tribe pointer; the subject is the cursor, not a unit' },
  { file: 'rubyPowerFxConfig.ts', id: 'ruby-buff-attack', why: 'your Rubies getting stronger (owner 2026-11-10): rides the floating +N/+N number, a point above the source; the subject is the run-wide Ruby strength, not a unit (the held Rubies get their own hand-buff)' },
  { file: 'rubyPowerFxConfig.ts', id: 'ruby-buff-health', why: 'your Rubies getting stronger (owner 2026-11-10): rides the floating +N/+N number, a point above the source; the subject is the run-wide Ruby strength, not a unit (the held Rubies get their own hand-buff)' },
  { file: 'PingLayer.tsx', id: 'hero-power-spark', why: 'the LIVE PING spark (R-PING-05): a one-shot attention burst on a pinged shop card, hand card or shop BUTTON, a player annotation and not an effect on a unit, so no beat or unit subject' },
  { file: 'lobbyKnockoutFx.ts', id: 'lobby-knockout', why: 'plays on a seat ROW of the lobby rail (HUD chrome): the subject is a player knocked out of the table, not a unit on the board' },
  { file: 'Recruit.tsx', id: 'coin', why: 'fires at the gold pill' },
  { file: 'useSeatDrag.tsx', id: 'coin', why: 'the Versus room sale (R-VERSUS-ROOM-SELL-01): fires where a room member card left its seat; room cards are player cards, not board units with a uid' },
  { file: 'useSeatDrag.tsx', id: 'landing-dust', why: 'the Versus room landing (R-VERSUS-ROOM-PLAY-01): fires at a room member card taking a seat, not a board unit with a uid' },
  { file: 'passLob.ts', id: 'duos-pass-send', why: 'the Duos pass stream (R-DUOS-PASS-05): from a released card that has already left the run into the teammate portrait (HUD), no board unit at either end' },
  { file: 'passLob.ts', id: 'duos-pass-arrive', why: 'the Duos arrival stream (R-DUOS-PASS-02): from the teammate portrait (HUD) to a hand slot; the def has no react layer, and the card forms through its own coalesce' },
  { file: 'VersusRoom.tsx', id: 'ground-slam', why: 'the Versus room VS slam (entrance and face-off beat): fires under the VS mark, room chrome with no unit' },
  { file: 'goldFuseBreak.ts', id: 'gold-fuse-break', why: 'the Gold Fuse break (R-TIMER-FUSE-02): fires where the fuse bar on the shop TIMER plaque (HUD chrome) snaps as the clock lights, never at a unit' },
  { file: 'Recruit.tsx', id: 'final-countdown-tick', why: 'the final-countdown burst: fires from the shop TIMER digits (HUD chrome) on each of the last five seconds, never at a unit' },
  { file: 'Recruit.tsx', id: 'self-buff-burst', why: 'the End-of-Turn economy burst (R-EOT-ECON-01): fires at the HUD control whose number moved (Tier stone, Refresh crystal, Gold pill), never at a unit' },
  { file: 'EndTurnButton.tsx', id: 'impact-dust', why: 'fires at the button' },
  { file: 'EndTurnButton.tsx', id: 'skip-sparks', why: 'the Skip click burst (R-SKIP-DIAMOND-01): fires at the End Turn diamond, HUD chrome, never at a unit' },
  { file: 'StatusBar.tsx', id: 'equipment-used-up', why: "the Equipment slot ran EMPTY — anchored on the slot button, which is HUD chrome and has no unit uid. The subject is the allowance, not a body on the board" },
  { file: 'EquipFxTuner.tsx', id: 'equipment-spark', why: "the tuner's TEST fire — screen coords with no run and no unit; the real call in Recruit.tsx carries the source uid" },
  { file: 'EquipFxTuner.tsx', id: '<dynamic>', why: "the tuner's TEST fire for the USE effect — the SELECTED Equipment's own def, slot to a stand-in point, no run and no unit; the real call carries the target uid" },
  { file: 'RefreshButton.tsx', id: 'impact-dust', why: 'fires at the button' },
  { file: 'ancientsSmoke.ts', id: 'ancient-reveal-spark', why: 'the Ancients reveal spark: lights where an Ancient offer card will appear, not a unit' },
  { file: 'ancientsSmoke.ts', id: 'ancient-slam-sparks', why: 'the Ancients reveal burst sparks: fly out of an Ancient offer card as it appears, not a unit' },
  { file: 'ancientsSmoke.ts', id: 'runeforge-land-dust', why: 'the Ancients landing dust: under an Ancient offer card or the hero-power BUTTON (HUD chrome), not a unit' },
  { file: 'ancientPickSlam.ts', id: 'gild-trail', why: 'the Ancients pick: the chosen offer card collapses into the triple trail, which flies to the hero-power BUTTON (HUD chrome), no unit on either end' },
  { file: 'AncientPanels.tsx', id: 'gild-trail', why: 'the Ancients awakening: an offered Ancient\'s panel figure pinches into a shooting star that flies to its offer card (overlay art to overlay card), no unit on either end' },
  { file: 'ancientsSmoke.ts', id: 'ancient-pick-impact', why: 'the Ancients pick impact: bursts on the hero-power BUTTON (HUD chrome), no unit' },
  { file: 'TavernUpButton.tsx', id: 'shop-tier-up', why: 'fires at the button' },
  { file: 'DuosMateDock.tsx', id: 'shop-tier-up', why: "the Duos teammate's tier-up (R-DUOS-MATE-SIGNALS-01): fires over the teammate PORTRAIT bottom right (HUD chrome); its subject is the teammate's shop, not a board unit" },
  { file: 'FreezeButton.tsx', id: 'freeze-blast', why: 'fires at the button' },
  { file: 'StatusBar.tsx', id: 'hero-power-spark', why: 'fires at the hero power button, not a unit' },
  { file: 'useAmplifiedSlotFx.ts', id: 'amplified-release', why: "the AMPLIFIED release (2026-11-01): two soft rings on the Equipment slot button as an Amplified activation fires. The subject is the slot's charge, not a body; the use def that travels to the target carries its uid" },
  { file: 'DiceRoll.tsx', id: 'dice-land', why: "the die's landing burst — at the power button or the cast point, never a unit" },
  { file: 'LobbyReveal.tsx', id: 'discover-glint', why: 'the lobby reveal magic sweep: glints over a hero portrait in the game-start line-up overlay, a player, not a unit (2026-10-31)' },
  { file: 'LobbyReveal.tsx', id: 'hero-power-spark', why: 'the lobby reveal lock-in: a sparkle pop on a rail slice (HUD chrome) as it locks in, no unit (2026-10-31)' },
  { file: 'GoodLuckIntro.tsx', id: 'good-luck-intro', why: 'the game-start "Good Luck" spark burst, anchored on the centre of the words in a full-screen overlay; no unit is its subject (2026-09-24)' },
  { file: 'entrance.ts', id: 'discover-arrive', why: "the Discover entrance's golden dust under an arriving OPTION card in the Discover / Choose One overlay: an offer, not a unit, so there is no uid (2026-09-25)" },
  { file: 'entrance.ts', id: 'discover-glint', why: "the Discover entrance's glints over an arriving option card's face: an offer, not a unit (2026-09-25)" },
  { file: 'entrance.ts', id: 'runeforge-land-dust', why: "the Runeforge entrance's dust under a landing rune TABLET in the forge overlay: an offer, not a unit, so there is no uid (2026-09-24)" },
  { file: 'entrance.ts', id: 'runeforge-embers', why: 'the Runeforge entrance embers, anchored on the forge floor under the tablet row; no unit is its subject (2026-09-24)' },
  { file: 'entrance.ts', id: 'runeforge-epic-flare', why: "the Epic Runeforge flare, anchored on the tablet row's centre in the forge overlay; no unit is its subject (2026-09-24)" },
  { file: 'rankTimeline.ts', id: 'rank-up', why: "the promotion hit on the post-game rank screen — anchored on the medal crest's screen centre; there is no run on screen and no unit" },
  { file: 'rankTimeline.ts', id: 'down-rank', why: "the demotion hit on the same screen (2026-09-21) — the down twin of `rank-up`, anchored on the old crest's screen centre; no run, no unit" },
  { file: 'Recruit.tsx', id: 'hero-power-target', why: 'fires at the click point on the targeted unit (cursor anchor), not via slot anchors' },
  { file: 'useCiaEnchantedFx.ts', id: 'cia-hp', why: 'fires on a SHOP offer card the moment Cia enchants it (recruit phase) — anchored to the card DOM rect, not a combat slot, and never replayed' },
  { file: 'useOnLoanFx.ts', id: 'funeral-on-loan', why: 'the persistent ON LOAN smoke on a HAND card, keyed by the `data-on-loan` DOM hook and followed by rect: a hand card is not a combat slot, so there is no unit uid to pass (2026-10-13)' },
  { file: 'useRuneArrivalFx.ts', id: 'rune-select-implosion', why: "the ARRIVAL implosion fires on a rune BADGE in the HUD tray as the lock-in ceremony hands the rune over — the subject is the rune, not a body on the board, and a badge has no unit uid (the same reason `runeTriggerFx` is here)" },
  { file: 'QuestBadges.tsx', id: 'rune-slot-break', why: 'fires at the locked 3rd rune slot in the HUD badge row, not a unit' },
  { file: 'runeTriggerFx.ts', id: '<dynamic>', why: 'fires on a rune BADGE in the status bar — a HUD node, not a unit, so there is no uid to pass' },
  { file: 'Recruit.tsx', id: '<dynamic>', why: "a Choose One EQUIPMENT's flourish, fired as its prompt opens (Prismatic Pick). The subject is the window, not a body — it is camera-anchored on the above-modal canvas, and no card on the board is involved in the decision" },
  { file: 'LibraryBrowser.tsx', id: '<dynamic>', why: "the By-card binder's ▶ PREVIEW STAGE — plays the selected def at the screen centre in the above-modal canvas, with no run and no unit; the real per-card cues (recruit + score + watcher) carry the card's uid" },
];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'node_modules') sourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

/** `playDef(` … matching parens, so a multi-line call is one match rather than a truncated first line. */
function callsIn(src: string): string[] {
  const calls: string[] = [];
  for (let i = src.indexOf('playDef('); i !== -1; i = src.indexOf('playDef(', i + 1)) {
    // Skip mentions inside comments and strings — `directCallScan.ts` documents the pattern in prose.
    const lineStart = src.lastIndexOf('\n', i) + 1;
    const line = src.slice(lineStart, i);
    if (line.includes('//') || line.includes('*') || line.includes("'") || line.includes('`')) continue;
    let depth = 0;
    let j = src.indexOf('(', i);
    for (; j < src.length; j++) {
      if (src[j] === '(') depth++;
      else if (src[j] === ')' && --depth === 0) break;
    }
    calls.push(src.slice(i, j + 1));
  }
  return calls;
}

/** The def id a call names, or the `<dynamic>` sentinel when it is an expression (a resolved `binding.def`).
 *  Shared by BOTH checks below on purpose: they derived it two different ways — one parsing the literal, one
 *  substring-testing for it — so a dynamic call could satisfy the offender check and simultaneously look
 *  stale to the other. One derivation, one answer. */
function idOf(call: string): string {
  return /playDef\(\s*'([^']+)'/.exec(call)?.[1] ?? '<dynamic>';
}

describe('every playDef call at a unit passes its uid', () => {
  it('has no unit-aimed call missing `uids`', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(UI_SRC)) {
      // The bridge itself defines playDef; its own doc comments name the pattern.
      if (file.endsWith('playDef.ts') || file.includes('directCallScan')) continue;
      const short = file.split(/[\\/]/).pop() ?? file;
      for (const call of callsIn(readFileSync(file, 'utf8'))) {
        if (call.includes('uids')) continue;
        const id = idOf(call);
        if (UNIT_LESS.some((u) => u.file === short && u.id === id)) continue;
        offenders.push(`${short}: playDef('${id}') — pass uids, or add it to UNIT_LESS with a reason`);
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });

  it('has no stale UNIT_LESS entry', () => {
    // An exemption that no longer matches a real call is a lie in a list whose whole job is to be trusted.
    const all = sourceFiles(UI_SRC).flatMap((f) => {
      const short = f.split(/[\\/]/).pop() ?? f;
      return callsIn(readFileSync(f, 'utf8')).map((c) => ({ short, call: c }));
    });
    const stale = UNIT_LESS.filter(
      (u) => !all.some(({ short, call }) => short === u.file && idOf(call) === u.id && !call.includes('uids')),
    );
    expect(stale.map((s) => `${s.file}: ${s.id}`), 'UNIT_LESS entries matching nothing').toEqual([]);
  });
});
