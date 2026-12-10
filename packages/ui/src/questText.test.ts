import { describe, it, expect } from 'vitest';
import type { QuestObjective, QuestReward } from '@game/core';
import { QUEST_DEFS } from '@game/content';
import { questObjectiveLines, questObjectiveText, questRewardText, questRewardLiveText } from './questText';
import { copyCastSpellText, stewardText } from './cardText';

describe('questText — objectives', () => {
  const cases: [QuestObjective, string][] = [
    [{ event: 'summon', count: 4, tribe: 'beast' }, 'Summon 4 Beasts'],
    [{ event: 'buy', count: 4, tribe: 'beast' }, 'Buy 4 Beasts'],
    [{ event: 'slaughter', count: 2 }, 'Kill 2 enemies'],
    [{ event: 'slaughter', count: 6, tribe: 'beast' }, 'Kill 6 enemies with Beasts'],
    [{ event: 'slaughter', count: 1 }, 'Kill 1 enemy'],
    [{ event: 'summonCombat', count: 8 }, 'Summon 8 minions in combat'],
    [{ event: 'summonCombat', count: 14, tribe: 'beast' }, 'Summon 14 Beasts in combat'],
    [{ event: 'attack', count: 12, tribe: 'beast' }, 'Attack 12 times with Beasts'],
    [{ event: 'deathrattle', count: 14 }, 'Trigger 14 Echoes'],
  ];
  for (const [o, text] of cases) {
    it(`${o.event}${o.tribe ? `/${o.tribe}` : ''} → "${text}"`, () => expect(questObjectiveText(o)).toBe(text));
  }
});

describe('questObjectiveLines — compound objectives', () => {
  it('a normal objective is a single line', () => {
    expect(questObjectiveLines({ event: 'deathrattle', count: 14 })).toEqual(['Trigger 14 Echoes']);
  });
  it("Author's Hand breaks into 3 progress lines, 0/N when untaken", () => {
    expect(questObjectiveLines({ event: 'authorsHand', count: 6 })).toEqual([
      'Shouts triggered 0/6',
      'Echoes triggered 0/6',
      'Rallies triggered 0/6',
    ]);
  });
  it("Author's Hand fills live sub-progress (clamped to the count)", () => {
    expect(questObjectiveLines({ event: 'authorsHand', count: 6 }, { shout: 2, echo: 6, rally: 9 })).toEqual([
      'Shouts triggered 2/6',
      'Echoes triggered 6/6',
      'Rallies triggered 6/6',
    ]);
  });
});

describe('stewardText — Steward of Spells live copy target', () => {
  it('names the most recent spell (highlighted), for normal + golden', () => {
    expect(stewardText('stewardofspells', false, 'Growth')).toBe('**End of Turn:** Get a copy of the last spell cast. ({{Growth}})');
    expect(stewardText('stewardofspells', true, 'Growth')).toBe('**End of Turn:** Get **2** copies of the last spell cast. ({{Growth}})');
  });
  it('is null until a spell has been cast, and null for other cards', () => {
    expect(stewardText('stewardofspells', false, undefined)).toBeNull();
    expect(stewardText('badgington', false, 'Growth')).toBeNull();
  });
});

describe('questText — rewards', () => {
  const cases: [QuestReward, string][] = [
    [{ kind: 'tribeAura', tribe: 'beast', attack: 3, health: 0 }, 'Your Beast Aura has +3 Attack'],
    [{ kind: 'grant', cards: ['badgington'], grantKeywords: ['W', 'DS'] }, 'Get a Badgington with Flurry and Ward'],
    [{ kind: 'recurringGrant', cards: ['feedalpha'] }, 'End of Turn: get Feed the Alpha'],
    [{ kind: 'combatFlag', flag: 'lawOfTeeth' }, 'Beast Slaughters and Rallies trigger an extra time'],
    [{ kind: 'combatFlag', flag: 'echoingCoop' }, 'Start of Combat: trigger your Echoes'],
    [{ kind: 'combatFlag', flag: 'oldHunt', amount: 7 }, 'Whenever a Beast attacks, give all Friendly and summoned Beasts +7/+7'], // R-AURA-03 (2026-09-28)
  ];
  for (const [r, text] of cases) {
    it(`${r.kind}/${'flag' in r ? r.flag : ''} → "${text}"`, () => expect(questRewardText(r)).toBe(text));
  }

  it('scalingTribeAura (Beast, Pack Mentality) states the Start of Combat grant, step, and cadence (R-AURA-03)', () => {
    const r: QuestReward = { kind: 'scalingTribeAura', tribe: 'beast', attack: 3, health: 1, per: 5, event: 'summonCombat', stepAttack: 3, stepHealth: 1 };
    expect(questRewardText(r)).toBe('Start of Combat: give all Friendly and summoned Beasts +3/+1. Improve this by +3/+1 every 5 Beasts summoned in combat');
  });

  it('impAura reads the current improvement magnitude', () => {
    expect(questRewardText({ kind: 'impAura', attack: 1, health: 1 })).toBe('Improve your Imps by +1/+1');
  });
  it('assemblyLine combatFlag reads its Avenge cadence', () => {
    expect(questRewardText({ kind: 'combatFlag', flag: 'assemblyLine', amount: 4 })).toBe('Avenge (4): add a Money Bot to your hand');
  });
  it('buffMechsPerAttachment recurring effect states the per-attachment grant', () => {
    expect(questRewardText({ kind: 'recurringEndOfTurn', effect: 'buffMechsPerAttachment' })).toBe('End of Turn: give your Mechs +2/+2 for every Attachment they have');
  });
  it('turn-11 recurring effects each render their own End-of-Turn line', () => {
    expect(questRewardText({ kind: 'recurringEndOfTurn', effect: 'undeadPlayedAtk' })).toBe('End of Turn: your Undead gain +3 Attack for each card you played this turn');
    expect(questRewardText({ kind: 'recurringEndOfTurn', effect: 'attachClingDrones' })).toBe('End of Turn: weld a Cling Drone onto up to 3 of your Mechs');
  });
  it('Passing Spears + Cratering Missive combat flags render their widen text', () => {
    expect(questRewardText({ kind: 'combatFlag', flag: 'passingSpears' })).toBe('Your Spear Wardens gain "Echo: when this dies, give its stats to a friendly minion"');
    expect(questRewardText({ kind: 'combatFlag', flag: 'crateringMissive' })).toBe("Your Cratering Hulks' overflow buffs ALL your minions, not just your Undead");
  });
  it('grantGolden renders "a Golden <card>" (Leader of the Pack showed only its Gold before)', () => {
    expect(questRewardText({ kind: 'grant', grantGolden: ['packleader'] })).toBe('Get a Golden Pack Leader');
  });
  it('baneDemonAura states the Demon widen', () => {
    expect(questRewardText({ kind: 'baneDemonAura', attack: 2, health: 2 })).toBe("Your Banes' Shout payoff also gives your Demons +2/+2");
  });
});

describe('questText — live reward magnitude (badge tooltip)', () => {
  it('scalingTribeAura (Pack Mentality) folds its CURRENT level + the countdown to the next step', () => {
    const r: QuestReward = { kind: 'scalingTribeAura', tribe: 'beast', attack: 4, health: 4, per: 5, event: 'summonCombat', stepAttack: 4, stepHealth: 4 };
    expect(questRewardLiveText(r, { scaling: { progress: 7, per: 5, attack: 12, health: 12 } }))
      .toBe('Now: Beasts +12/+12 at Start of Combat · +4/+4 in 3 more');
    // A pre-2026-09-28 run (no level banked) falls back to its legacy baked channel.
    expect(questRewardLiveText(r, { beastAura: { attack: 12, health: 12 }, scaling: { progress: 7, per: 5 } }))
      .toBe('Now: Beasts +12/+12 · +4/+4 in 3 more');
  });
  it('The Old Hunt prints no run-wide total any more (its text is already the current value)', () => {
    expect(questRewardLiveText({ kind: 'combatFlag', flag: 'oldHunt', amount: 3 }, { beastAura: { attack: 9, health: 9 } })).toBeNull();
  });
  it('tribeAura shows the current Beast aura total', () => {
    expect(questRewardLiveText({ kind: 'tribeAura', tribe: 'beast', attack: 2, health: 2 }, { beastAura: { attack: 6, health: 6 } }))
      .toBe('Now: Beasts +6/+6');
  });
  it('umbralEnergy shows its live per-spell Start-of-Combat grant', () => {
    expect(questRewardLiveText({ kind: 'combatFlag', flag: 'umbralEnergy' }, { spellsCast: 5 }))
      .toBe('Now: Dragons +10/+10 at Start of Combat (5 Shop spells cast)');
  });
  it('beastPlayBuff (Den Marker) shows the current per-play grant + countdown to the next improve', () => {
    const r: QuestReward = { kind: 'beastPlayBuff', attack: 2, health: 2, step: 2, per: 3 };
    // 4 Beasts played → 1 improve done (+2/+2), so the grant is +4/+4; next improve in 2 more (3 − 4%3).
    expect(questRewardLiveText(r, { denMarkerCount: 4 }))
      .toBe('Now: Beasts +4/+4 when played · +2/+2 in 2 more Beasts');
    // Fresh (0 played) → base +2/+2, next in 3.
    expect(questRewardLiveText(r, { denMarkerCount: 0 }))
      .toBe('Now: Beasts +2/+2 when played · +2/+2 in 3 more Beasts');
  });
  it('returns null for a reward with no live-varying magnitude', () => {
    expect(questRewardLiveText({ kind: 'gainGold', amount: 10 }, {})).toBeNull();
  });
});

describe('every quest reward renders text', () => {
  /**
   * `questRewardText` ends in `default: return ''`, so a reward kind added without a case here ships a quest card
   * with a name, an objective, and a BLANK reward line — and nothing fails. Three Set-2 kinds shipped that way
   * before this test existed. Walking the real quest list is the only check that stays true as content grows.
   */
  it('no quest in the game has an empty reward line', () => {
    const blank = QUEST_DEFS.filter((q) => !questRewardText(q.reward).trim()).map((q) => `${q.name} (${q.reward.kind})`);
    expect(blank, 'these quests render no reward text').toEqual([]);
  });

  it('the Set-2 reward kinds read as their card text', () => {
    expect(questRewardText({ kind: 'rubyStatGain', attack: 2, health: 2 })).toBe('Your Rubies gain +2/+2 permanently');
    expect(questRewardText({ kind: 'rubyExtraCasts', amount: 1, scope: 'always' })).toBe('Your Rubies cast an additional time');
    expect(questRewardText({ kind: 'rubyExtraCasts', amount: 2, scope: 'firstEachTurn' })).toBe('Your first Ruby each turn casts 2 additional times');
    expect(questRewardText({ kind: 'questGoldTribeBuff', tribe: 'dwarf', per: 5, attack: 3, health: 3 })).toBe('Every 5 Gold spent gives your Dwarves +3/+3');
    expect(questRewardText({ kind: 'tribeRallySlaughterExtra', tribe: 'dwarf' })).toBe('Your Dwarves Rallies and Slaughters trigger an additional time');
  });

  it('Rubies and Ales are named in grant rewards', () => {
    expect(questRewardText({ kind: 'grant', randomTribe: 'kobold', randomCount: 1, randomRuby: 3 })).toContain('3 Rubies');
    expect(questRewardText({ kind: 'grant', randomTribe: 'dwarf', randomCount: 1, randomAle: 1 })).toContain('a random Dwarven Ale');
  });

  it('"Cast N Rubies" is distinct from "Cast N Shop spells"', () => {
    expect(questObjectiveText({ event: 'castRuby', count: 8 })).toBe('Cast 8 Rubies');
    expect(questObjectiveText({ event: 'castSpell', count: 8 })).toBe('Cast 8 Shop spells');
  });
});

describe('Rune of Recollection names the spell you are getting (owner ask 2026-08-03)', () => {
  const reward = { kind: 'recurringEndOfTurn', effect: 'copyFirstSpell' } as const;

  it('names the first spell cast this turn', () => {
    expect(questRewardLiveText(reward, { firstSpellId: 'growth' })).toBe('Now: a copy of Growth');
  });
  it("Elder's Voice names the Shout its End of Turn will repeat (live-text rule)", () => {
    const voice = { kind: 'runeEldersVoice' } as const;
    expect(questRewardLiveText(voice, {})).toBe('Now: no Shout played yet this turn');
    expect(questRewardLiveText(voice, { eldersVoiceShout: { cardId: 'd2_broodfire' } })).toBe('Now: repeats Broodfire');
    expect(questRewardLiveText(voice, { eldersVoiceShout: { cardId: 'd2_broodfire', golden: true } })).toBe('Now: repeats Gilded Broodfire');
  });

  it('says so plainly before anything has been cast', () => {
    // The authored text ("a copy of the first spell you cast this turn") names no card, which is the whole
    // problem — so the empty state has to be explicit rather than silent.
    expect(questRewardLiveText(reward, {})).toBe('Now: no Shop spell cast yet this turn');
  });

  it('leaves OTHER recurring End-of-Turn rewards alone', () => {
    expect(questRewardLiveText({ kind: 'recurringEndOfTurn', effect: 'grantAles' } as never, {})).toBeNull();
  });
});

describe('copyCastSpellText — Comet Conductor names the spell its Rally copies (owner 2026-09-11)', () => {
  it('prints the first spell cast this turn, plain and gilded, and the base text when nothing was cast', () => {
    expect(copyCastSpellText('ce3_conductor', false, { firstThisTurn: 'Growth' })).toBe('**Rally:** get a copy of {{Growth}}, the first **Shop spell** you cast this turn.');
    expect(copyCastSpellText('ce3_conductor', true, { firstThisTurn: 'Growth' })).toBe('**Rally:** get **2** copies of {{Growth}}, the first **Shop spell** you cast this turn.');
    expect(copyCastSpellText('ce3_conductor', false, {})).toBeNull();
  });
});
