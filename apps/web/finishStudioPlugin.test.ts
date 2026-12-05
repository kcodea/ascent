import { describe, expect, it } from 'vitest';
import { planFinishSave } from './finishStudioPlugin';

const good = {
  finishes: { 'classic-holo': { name: 'Classic holo', look: { pk: 0.55, pkArea: 'background' } }, cosmos: { name: 'Cosmos', look: {} } },
  skins: { skin_sylus_4: 'classic-holo' },
};

describe('planFinishSave', () => {
  it('writes a sorted, versioned book', () => {
    const plan = planFinishSave(good);
    expect(plan.status).toBe(200);
    const out = JSON.parse(plan.data!) as { version: number; finishes: Record<string, unknown>; skins: Record<string, string> };
    expect(out.version).toBe(1);
    expect(Object.keys(out.finishes)).toEqual(['classic-holo', 'cosmos']);
    expect(out.skins).toEqual({ skin_sylus_4: 'classic-holo' });
  });

  it('rejects a skin that points at a finish the save does not hold', () => {
    expect(planFinishSave({ ...good, skins: { skin_sylus_4: 'gone' } }).status).toBe(400);
  });

  it('rejects bad ids and bad look values', () => {
    expect(planFinishSave({ finishes: { 'Bad Id': { name: 'x', look: {} } }, skins: {} }).status).toBe(400);
    expect(planFinishSave({ ...good, skins: { '../etc': 'cosmos' } }).status).toBe(400);
    expect(planFinishSave({ finishes: { a: { name: 'x', look: { pk: 'url(evil)' } } }, skins: {} }).status).toBe(400);
    expect(planFinishSave({ finishes: { a: { name: 'x', look: { pk: Number.NaN } } }, skins: {} }).status).toBe(400);
    expect(planFinishSave({ finishes: { a: { name: '', look: {} } }, skins: {} }).status).toBe(400);
    expect(planFinishSave('nope').status).toBe(400);
  });
});
