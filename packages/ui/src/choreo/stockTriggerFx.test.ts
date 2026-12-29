import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { bindingFor } from './bindings';
import { STOCK_TRIGGER_DEFS, cardHasEcho, isRallyMedallion, lightsShopRally, triggerFxFor, type RallyBeat } from './stockTriggerFx';
import { CARD_EVENT_SLOTS } from '../fx/ui/cardEventSlots';
import type { FxCardRow } from '../fx/ui/catalogView';

const saved = (...ids: string[]) => (id: string): boolean => ids.includes(id);
const nothingSaved = saved();
const everythingSaved = (): boolean => true;

/** A Rally card and a non-Rally card with NO binding of their own at `rally`, found from the live data. */
const cards = Object.values(CARD_INDEX).filter((c) => !c.spell);
const rallier = cards.find((c) => (c.keywords as readonly string[]).includes('RL') && bindingFor(c.id, 'rally') === null)!;
const nonRallier = cards.find((c) => !(c.keywords as readonly string[]).includes('RL'))!;
const echoCard = cards.find((c) => c.effects.some((e) => e.on === 'onDeath'))!;

describe('triggerFxFor (R-FX-TRIGGER-STOCK-01)', () => {
  it('names one stock def per trigger that used to show only the medallion pulse', () => {
    expect(STOCK_TRIGGER_DEFS).toEqual({
      startOfCombat: 'medallion',
      endOfTurn: 'medallion',
      rally: 'medallion',
      echo: 'echo-stock',
      watcher: 'watcher-stock',
    });
  });

  it('every stock def that is meant to be live exists in the registry', async () => {
    await import('../fx/primitives');
    const { getDef } = await import('../fx/fxDefs');
    for (const kind of ['startOfCombat', 'endOfTurn', 'rally'] as const) {
      expect(getDef(STOCK_TRIGGER_DEFS[kind]), kind).toBeDefined();
    }
  });

  it('resolves nothing until the stock def is saved, so the pulse stays as the fallback', () => {
    for (const kind of ['startOfCombat', 'avenge', 'echo', 'endOfTurn', 'watcher'] as const) {
      expect(triggerFxFor(nonRallier.id, kind, nothingSaved), kind).toBe(bindingFor(nonRallier.id, kind));
    }
  });

  it('resolves the stock def by name once it exists', () => {
    expect(triggerFxFor(echoCard.id, 'echo', saved('echo-stock'))).toEqual({ def: 'echo-stock' });
    expect(triggerFxFor(echoCard.id, 'echo', saved('avenge-stock'))).toBeNull();
  });

  it('a card\'s own binding outranks the stock effect', () => {
    expect(bindingFor('d2_chorus', 'rally')?.def).toBe('chorusdrake-rally');
    expect(triggerFxFor('d2_chorus', 'rally', everythingSaved)?.def).toBe('chorusdrake-rally');
  });

  it('the stock Rally reaches Rally cards only: every attacker is asked, most do not rally', () => {
    expect(triggerFxFor(rallier.id, 'rally', everythingSaved)).toEqual({ def: 'medallion' });
    expect(triggerFxFor(nonRallier.id, 'rally', everythingSaved)).toBeNull();
  });

  it('a kind with no stock effect is exactly bindingFor', () => {
    expect(triggerFxFor(nonRallier.id, 'death', everythingSaved)).toBe(bindingFor(nonRallier.id, 'death'));
    expect(triggerFxFor(null, 'echo', everythingSaved)).toBeNull();
  });

  it('cardHasEcho reads the card\'s own onDeath effect', () => {
    expect(cardHasEcho(echoCard.id)).toBe(true);
    expect(cardHasEcho(null)).toBe(false);
    expect(cardHasEcho('no-such-card')).toBe(false);
  });

  it('the workbench offers an On Echo slot on Echo cards, bound at the `echo` kind', () => {
    const slot = CARD_EVENT_SLOTS.find((s) => s.id === 'echo')!;
    const row = (cardId: string): FxCardRow => ({ cardId, spell: false } as FxCardRow);
    expect(slot.kindFor(row(echoCard.id))).toBe('echo');
    const noEcho = cards.find((c) => !c.effects.some((e) => e.on === 'onDeath'))!;
    expect(slot.kindFor(row(noEcho.id))).toBeNull();
  });
});

describe('the Rally medallion plays on every Rally (R-FX-RALLY-MEDALLION-01)', () => {
  const src = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');

  it('a Rally pulse in a fight plays the medallion, whatever the card has bound', () => {
    const replay = src('../useCombatReplay.ts');
    const pulse = replay.slice(replay.indexOf('const firePulse ='), replay.indexOf('setRallyPulse(', replay.indexOf('const firePulse =')));
    expect(pulse).toContain('playDef(STOCK_TRIGGER_DEFS.rally');
    expect(pulse).not.toMatch(/triggerFxFor|bindingFor/);
  });

  it('a card with its own Rally effect still has it, and only the stock one is the medallion', () => {
    for (const id of ['d2_chorus', 'dm_gasket', 'b2_echohorn']) expect(isRallyMedallion(triggerFxFor(id, 'rally', everythingSaved)!.def), id).toBe(false);
    expect(isRallyMedallion(triggerFxFor(rallier.id, 'rally', everythingSaved)!.def)).toBe(true);
  });

  const beat = (id: string, startMs: number, more: Partial<RallyBeat> = {}): RallyBeat => ({ id, startMs, trigger: 'onAttack', family: 'rally', mode: 'ownBeat', source: { uid: 'a' }, ...more });
  it('a Rally set off in the Shop lights its own minion once', () => {
    const rune = beat('rune', 0, { trigger: 'endOfTurn', family: 'endOfTurn', source: {} });
    const rally = beat('rally', 120), second = beat('second', 200), again = beat('again', 900);
    const all = [rune, rally, second, again];
    expect(all.map((b) => lightsShopRally(b, ['RL'], all))).toEqual([false, true, false, true]);
    expect(lightsShopRally(rally, [], all), 'a minion that only watches the attack').toBe(false);
  });

  it('Lasting Cadence\'s own beat already lights the minion, so the Rally inside it does not again', () => {
    const cadence = beat('cadence', 0, { trigger: 'endOfTurn', family: 'endOfTurn' }), rally = beat('rally', 120);
    expect(lightsShopRally(rally, ['RL'], [cadence, rally])).toBe(false);
  });
});
