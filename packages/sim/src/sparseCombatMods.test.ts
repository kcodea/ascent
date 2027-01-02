import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { createRun, snapshotBoard } from './index';
import { questCombatMods } from './reducer';

/** R-PERF-SPARSE-MODS-01: a side's combat mods hold only what the side owns, and are never built as one huge object. */
describe('questCombatMods stays small and quick to build', () => {
  it('names no mod the side does not own, and a snapshot still always carries the field', () => {
    const s = { ...createRun(7), questFlags: { runeFury: true } } as ReturnType<typeof createRun>;
    const mods = questCombatMods(s);
    expect(mods.runeFury).toBe(true);
    expect(Object.values(mods).filter((v) => v === undefined)).toEqual([]);
    expect(snapshotBoard(createRun(7))).toHaveProperty('questMods');
  });

  it('is written in parts V8 keeps in its fast form (one object of 263 properties cost ~0.5 ms a call)', () => {
    const src = readFileSync(new URL('./reducer.ts', import.meta.url), 'utf8');
    const sf = ts.createSourceFile('reducer.ts', src, ts.ScriptTarget.Latest, true);
    const sizes: number[] = [];
    sf.forEachChild((n) => {
      if (!ts.isFunctionDeclaration(n) || n.name?.text !== 'questCombatMods') return;
      const ret = n.body!.statements.find(ts.isReturnStatement)!.expression as ts.CallExpression;
      for (const a of ret.arguments) sizes.push((a as ts.ObjectLiteralExpression).properties.length);
    });
    expect(sizes.reduce((a, b) => a + b, 0)).toBeGreaterThan(200); // a vacuous pass guard
    expect(Math.max(...sizes), 'start another part in the definedOnly(...) call').toBeLessThan(200);
  });
});
