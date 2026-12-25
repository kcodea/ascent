import type { Plugin } from 'vite';

/**
 * COLD TOP LEVEL (R-PERF-COLD-TOPLEVEL-01). A bundle's top level is ONE function to the JavaScript engine: here, a
 * 12 MB one. A loop left at the top level makes that function "hot", and Safari's engine then compiles the whole
 * function to machine code to speed the loop up: tens of MB held for the life of the page on an iPhone, for code
 * that runs once. So every top-level loop is moved into a little function of its own at build time.
 *
 * Runs per source file (a module's top level becomes part of its bundle's). A loop that declares a `var` (it would stop being visible outside),
 * or awaits, is left alone.
 */

interface Node { type: string; start: number; end: number; [k: string]: unknown }

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const LOOP = /^(For|ForIn|ForOf|While|DoWhile)Statement$/;
const OWN_FUNCTION = /Function|^(MethodDefinition|PropertyDefinition|StaticBlock)$/;

function children(n: Node): Node[] {
  const out: Node[] = [];
  for (const v of Object.values(n)) {
    if (Array.isArray(v)) { for (const x of v) if (isNode(x)) out.push(x); } else if (isNode(v)) out.push(v);
  }
  return out;
}

/** Does this loop hold something that only works where it stands? */
function pinned(n: Node): boolean {
  if (n.type === 'AwaitExpression' || (n.type === 'ForOfStatement' && n.await === true)) return true;
  if (n.type === 'VariableDeclaration' && n.kind === 'var') return true;
  if (n.type === 'BreakStatement' || n.type === 'ContinueStatement') return isNode(n.label);
  if (OWN_FUNCTION.test(n.type)) return false;
  return children(n).some(pinned);
}

/** The outermost loops that run as part of the top level itself (not inside any function). */
export function topLevelLoops(ast: Node): Node[] {
  const found: Node[] = [];
  const visit = (n: Node): void => {
    if (OWN_FUNCTION.test(n.type)) return;
    if (LOOP.test(n.type)) { found.push(n); return; }
    for (const c of children(n)) visit(c);
  };
  visit(ast);
  return found;
}

export function wrapTopLevelLoops(code: string, ast: Node): string | null {
  const loops = topLevelLoops(ast).filter((l) => !pinned(l)).sort((a, b) => b.start - a.start);
  if (loops.length === 0) return null;
  let out = code;
  for (const l of loops) out = `${out.slice(0, l.start)};(function () { ${out.slice(l.start, l.end)}\n})();${out.slice(l.end)}`;
  return out;
}

export function coldTopLevelPlugin(): Plugin {
  return {
    name: 'ascent-cold-top-level',
    apply: 'build',
    enforce: 'post',
    transform(code, id) {
      if (!/\.[cm]?[jt]sx?(\?|$)/.test(id) || !/\b(?:for|while|do)\b/.test(code)) return null;
      const out = wrapTopLevelLoops(code, this.parse(code) as unknown as Node);
      return out === null ? null : { code: out, map: null };
    },
  };
}
