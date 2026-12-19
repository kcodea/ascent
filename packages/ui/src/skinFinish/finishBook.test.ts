import { describe, expect, it } from 'vitest';
import { COSMETICS, cosmeticOf } from '@game/progression';
import { planFinishSave } from '../../../../apps/web/finishStudioPlugin';
import book from './finishes.json';
import { readBook, writeBook } from './finishStore';
import { ALL_HOLOS, NO_HOLOS } from './holoScope';

/**
 * THE FINISH BOOK (R-PROG-PACK-35). The server can hand out the holographic version of ANY pack minion skin, and it
 * knows nothing about finishes: so every such skin must wear one, or a player would open a "holographic" card that looks
 * exactly like the plain one.
 */
describe('the finish book', () => {
  const parsed = readBook(book);

  it('every minion skin a pack can give wears a finish that exists', () => {
    const skins = COSMETICS.filter((c) => c.category === 'minion_skin' && c.active && c.acquisition.type === 'crate');
    expect(skins.length).toBeGreaterThan(0);
    const bare = skins.filter((c) => !parsed.finishes[parsed.skins[c.id] ?? '']).map((c) => c.id);
    expect(bare, 'give these a finish in the Finish Studio').toEqual([]);
  });

  it('every entry names a real minion skin', () => {
    const stray = Object.keys(parsed.skins).filter((id) => cosmeticOf(id)?.category !== 'minion_skin');
    expect(stray).toEqual([]);
  });

  it('the committed file is exactly what the Studio would save', () => {
    const plan = planFinishSave(writeBook(parsed));
    expect(plan.status).toBe(200);
    expect(JSON.parse(plan.data!)).toEqual(book);
  });

  it('the default scope shows no holographic version; the Studio scope shows all', () => {
    expect(NO_HOLOS.has('skin_sylus_4')).toBe(false);
    expect(ALL_HOLOS.has('skin_sylus_4')).toBe(true);
  });
});
