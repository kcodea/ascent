import { describe, expect, it } from 'vitest';
import { parseAst } from 'rollup/parseAst';
import { topLevelLoops, wrapTopLevelLoops } from './coldTopLevelPlugin';

type Ast = Parameters<typeof topLevelLoops>[0];
const parse = (code: string): Ast => parseAst(code) as unknown as Ast;
const wrap = (code: string): string => wrapTopLevelLoops(code, parse(code)) ?? code;

/** R-PERF-COLD-TOPLEVEL-01: no loop stays at a bundle's top level, and the code still does the same thing. */
describe('coldTopLevelPlugin', () => {
  it('moves every kind of top-level loop into its own function, also inside a block', () => {
    const code = 'const a = [];\nfor (let i = 0; i < 3; i++) a.push(i);\nfor (const x of [7]) a.push(x);\nfor (const k in { q: 1 }) a.push(k);\nlet n = 0;\nwhile (n < 2) n++;\nif (n) { do { n--; } while (n > 0); }\na.push(n);';
    const out = wrap(code);
    expect(topLevelLoops(parse(code))).toHaveLength(5);
    expect(topLevelLoops(parse(out))).toHaveLength(0);
    const run = (c: string): unknown => new Function(`${c}\nreturn a;`)();
    expect(run(out)).toEqual(run(code));
  });

  it('leaves loops inside functions, and files with no top-level loop, alone', () => {
    const code = 'export function f() { for (const x of [1]) f(x); }\nconst g = () => { while (true) break; };';
    expect(wrapTopLevelLoops(code, parse(code))).toBeNull();
  });

  it('leaves a loop that only works where it stands', () => {
    for (const code of ['for (var i = 0; i < 2; i++);\nexport { i };', 'for (const x of [1]) await x;']) expect(wrapTopLevelLoops(code, parse(code))).toBeNull();
  });
});
