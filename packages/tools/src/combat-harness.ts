/**
 * Headless combat harness (handoff M0). Resolves a fixed matchup, prints the
 * narrated event log, and proves determinism by re-running the same seed and
 * comparing byte-for-byte. Run with: `npm run harness`.
 */
import { simulate, makeRng, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX, validateCards } from '@game/content';

validateCards();

const player: BoardMinion[] = [
  { cardId: 'kennel', attack: 2, health: 3 },
  { cardId: 'pack', attack: 2, health: 2 },
  { cardId: 'alley', attack: 2, health: 4 },
  { cardId: 'gnash', attack: 6, health: 6 },
];

const enemy: BoardMinion[] = [
  { cardId: 'sandbag', attack: 0, health: 4 },
  { cardId: 'cleric', attack: 4, health: 4 },
  { cardId: 'pack', attack: 2, health: 2 },
  { cardId: 'alley', attack: 1, health: 1 },
];

const SEED = 0xa5ce47;

type Result = ReturnType<typeof simulate>;

function nameMap(result: Result): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of [...result.initial.player, ...result.initial.enemy]) map.set(m.uid, m.name);
  for (const ev of result.events) if (ev.type === 'summon') map.set(ev.minion.uid, ev.minion.name);
  return map;
}

function describe(ev: CombatEvent, names: Map<string, string>): string {
  const n = (uid: string): string => names.get(uid) ?? uid;
  switch (ev.type) {
    case 'sc':
      return `  ⚡ ${ev.text}`;
    case 'bankedCast':
      return `  ✧ ${ev.side} casts ${ev.spellId}${ev.count && ev.count > 1 ? ` x${ev.count}` : ''} (banked for this fight)`;
    case 'tribeAura':
      return `  🌊 ${ev.side} ${ev.tribe} aura rises`;
    case 'spellcast':
      return `  ✨ ${ev.side} casts a spell (#${ev.count})`;
    case 'proccrit':
      return `  ✦ ${n(ev.source)} DOUBLE trigger (${ev.mult}x)`;
    case 'attack':
      return `→ ${n(ev.attacker)} attacks ${n(ev.defender)}${ev.swing > 0 ? ' (windfury)' : ''}`;
    case 'dmg':
      return `   ${n(ev.target)} takes ${ev.amount}  (${ev.remainingHp} hp left)`;
    case 'shield':
      return `   ◇ ${n(ev.target)}'s Divine Shield absorbs it`;
    case 'wardDowngrade':
      return `   ◇ ${n(ev.target)}'s Resilient Ward absorbs it (a plain Ward remains)`;
    case 'shieldUp':
      return `   ◇ ${n(ev.target)} gains a Divine Shield`;
    case 'heal':
      return `   ♥ ${ev.label}: ${ev.heals.map((h) => `${n(h.target)} healed ${h.amount} to ${h.health}`).join(', ')}`;
    case 'poison':
      return `   ☠ ${n(ev.target)} is destroyed by Venomous`;
    case 'reborn':
      return `   ♻ ${n(ev.target)} is Reborn at 1 hp`;
    case 'death':
      return `   † ${n(ev.target)} dies`;
    case 'reveal':
      return `   ◐ ${n(ev.target)} loses Stealth`;
    case 'keyword':
      return `   ✚ ${n(ev.target)} gains ${ev.keyword}${ev.source ? ` (from ${n(ev.source)})` : ''}`;
    case 'keywordLost':
      return `   ✖ ${n(ev.target)} loses ${ev.keyword}${ev.source ? ` (to ${n(ev.source)})` : ''}`;
    case 'venomLost':
      return `   ☣ ${n(ev.target)} spends its Venomous`;
    case 'boardFallen':
      return `   ✖ ${ev.side}'s board ${ev.member + 1} has fallen`;
    case 'teamSend':
      return `   ⇢ ${ev.side}'s board ${ev.member + 1} sends its teammate a gift`;
    case 'shopSpellTally':
      return `   ⋯ ${ev.side} has cast ${ev.count} Shop spell${ev.count === 1 ? '' : 's'} this turn`;
    case 'runeMeter':
      return `   ⋯ ${ev.side}'s ${ev.flag} meter: ${ev.count}/${ev.per}`;
    case 'runeSequence':
      return `   ⋯ ${ev.side}'s Sequencing: ${ev.seq.length > 0 ? ev.seq.join(', ') : 'paid, starts over'}`;
    case 'tagIn':
      return `   ⇄ ${ev.side}'s board ${ev.member + 1} steps in (${ev.minions.map((m) => m.name).join(', ')})`;
    case 'flyIn':
      return `   ⇉ ${ev.side}'s board ${ev.member + 1} flies in to the empty slots (${ev.minions.map((m) => m.name).join(', ')})`;
    case 'summon':
      return `   + ${ev.minion.name} (${ev.minion.attack}/${ev.minion.health}) summoned on ${ev.side}`;
    case 'ascend':
      return `   ★ ${n(ev.target)} ascends into ${ev.into}`;
    case 'buff':
      return `   ↑ ${n(ev.target)} +${ev.attack}/+${ev.health}`;
    case 'improve':
      return `   ✦ ${n(ev.target)} aura +${ev.amount}/+${ev.amount}`;
    case 'maxGold':
      return `   ◉ ${n(ev.target)}'s Avenge raises max Gold +${ev.amount}`;
    case 'bonusGold':
      return `   ◉ ${ev.side} banks +${ev.amount} Gold for next turn${ev.source ? ` (${n(ev.source)})` : ''}`;
    case 'rally':
      return `   ☠ ${n(ev.source)}'s Rally fires ${n(ev.target)}'s Deathrattle`;
    case 'overflow':
      return `   ✦ ${CARD_INDEX[ev.cardId]?.name ?? ev.cardId} has no space (${ev.side})`;
    case 'epicFire':
      return `   ✦ ${n(ev.source)} multiplies the trigger`;
    case 'echoAgain':
      return `   ☠ ${n(ev.source)} makes ${n(ev.target)}'s Echo go off again`;
    case 'shout':
      return `   📣 ${n(ev.source)} triggers ${n(ev.target)}'s Shout`;
    case 'toHand':
      return `   ✋ ${CARD_INDEX[ev.cardId]?.name ?? ev.cardId} added to hand`;
    case 'handBuff':
      return `   ✋ ${CARD_INDEX[ev.cardId]?.name ?? ev.cardId} in hand +${ev.attack}/+${ev.health} (permanent)`;
    case 'hpGrant':
      return `   ✦ ${n(ev.target)} HP-grant now +${ev.amount}`;
    case 'spellProgress':
      return `   ✦ ${n(ev.target)} spell tally now ${ev.amount}`;
    case 'minionQuestProgress':
      return `   ✦ ${n(ev.target)} Quest counter now ${ev.progress}`;
    case 'minionQuestComplete':
      return `   ✦ ${n(ev.target)} completes its Quest (${ev.reward})`;
    case 'questTrigger':
      return `   ✷ ${ev.side}'s ${ev.flag} triggered`;
    case 'questComplete':
      return `   ✦ ${ev.side}'s quest ${ev.questId} completes mid-combat`;
    case 'pummelTrigger':
      return `   ⚑ ${n(ev.source)}'s PUMMEL triggers (${ev.marker})`;
  }
}

const board = (b: BoardMinion[]): string =>
  b.map((m) => `${CARD_INDEX[m.cardId]?.name ?? m.cardId} ${m.attack}/${m.health}`).join(', ');

const a = simulate(player, enemy, makeRng(SEED), CARD_INDEX);
const b = simulate(player, enemy, makeRng(SEED), CARD_INDEX);
const deterministic = JSON.stringify(a) === JSON.stringify(b);

const names = nameMap(a);

console.log('\n=== ASCENT — combat harness ===\n');
console.log('PLAYER:', board(player));
console.log('ENEMY: ', board(enemy));
console.log(`\n--- event log (seed 0x${SEED.toString(16)}) ---`);
for (const ev of a.events) console.log(describe(ev, names));
console.log(
  `\nRESULT: ${a.result.toUpperCase()}${a.result === 'lose' ? ` — player loses ${a.playerDamage} Resolve` : ''}`,
);
console.log(`EVENTS: ${a.events.length}`);
console.log(
  `\nDETERMINISM: re-running the same seed produced ${
    deterministic ? 'an IDENTICAL' : 'a DIFFERENT'
  } result  ${deterministic ? '✓' : '✗ — BUG'}`,
);

// ── Second matchup: PUMMEL (X), the damage meter (owner keyword 2026-09-21) ──────────────────────
// The fixture above has no meter body, so the `pummelTrigger` narration never printed. Goldvein (2 Attack,
// "Pummel (6): Gain 3 Gold next turn. (Once per combat)") into three 0/1 sandbags reaches 6 on its THIRD hit —
// the blow that also kills the last foe — so this prints the trigger as the last thing before the death (the
// last-attack case the replay must still play in full). Same self-relative determinism check as the main matchup.
const meterPlayer: BoardMinion[] = [{ cardId: 'k3_goldvein', attack: 2, health: 3 }];
const meterEnemy: BoardMinion[] = [
  { cardId: 'sandbag', attack: 0, health: 1 },
  { cardId: 'sandbag', attack: 0, health: 1 },
  { cardId: 'sandbag', attack: 0, health: 1 },
];
const METER_SEED = 0x9a71d;
const m1 = simulate(meterPlayer, meterEnemy, makeRng(METER_SEED), CARD_INDEX);
const m2 = simulate(meterPlayer, meterEnemy, makeRng(METER_SEED), CARD_INDEX);
const meterDeterministic = JSON.stringify(m1) === JSON.stringify(m2);
const meterNames = nameMap(m1);
console.log('\n=== damage-meter matchup (pummelTrigger) ===\n');
console.log('PLAYER:', board(meterPlayer));
console.log('ENEMY: ', board(meterEnemy));
console.log(`\n--- event log (seed 0x${METER_SEED.toString(16)}) ---`);
for (const ev of m1.events) console.log(describe(ev, meterNames));
const triggers = m1.events.filter((ev) => ev.type === 'pummelTrigger').length;
console.log(`\nPUMMEL TRIGGERS: ${triggers}  (bonus Gold carried back: ${m1.playerBonusGold ?? 0})`);
console.log(
  `DETERMINISM: re-running the same seed produced ${
    meterDeterministic ? 'an IDENTICAL' : 'a DIFFERENT'
  } result  ${meterDeterministic ? '✓' : '✗ — BUG'}`,
);

if (!deterministic || !meterDeterministic) process.exit(1);
