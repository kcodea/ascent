import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// R-PHONE-DRAG-02 (owner 2026-10-29, real phone: "Mobile dragging still feels stutter/janky ... Feels like it is
// stuttering trying to catch up"). A selector that puts a class in front of a FEATURELESS subject (`.x *`, `.x > *`,
// `.x ::before`) makes the browser restyle the whole subtree of ANY element that gains or loses that class, wherever
// the rule was meant to apply: the invalidation is keyed on the class name alone. `.roundrail-wrap.dragging *` (the
// replay rail's own grab cursor) shared its class with `body.dragging`, so every card pickup and every drop restyled
// the whole document (476 elements, ~20 ms on a 4x-throttled phone profile). A class that the game toggles on <body>
// or <html> must never sit in front of a featureless subject in any stylesheet.

/** Split on top-level occurrences of any char in `chars` (outside parentheses and brackets). */
function splitTop(s: string, chars: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (depth === 0 && chars.includes(c)) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}

const compounds = (sel: string): string[] => splitTop(sel.replace(/\s*([>+~])\s*/g, ' ').trim(), ' ').filter(Boolean);

/** A compound the browser cannot key an invalidation on: `*`, or only pseudo-classes / pseudo-elements. */
function featureless(c: string): boolean {
  return c.replace(/::?[a-z-]+(\((?:[^()]|\([^()]*\))*\))?/gi, '').replace(/^\*/, '') === '';
}

/** The classes a compound names directly (not inside a :not() / :has() / :is() argument). */
const classesOf = (c: string): string[] =>
  [...c.replace(/:[a-z-]+\((?:[^()]|\([^()]*\))*\)/gi, '').matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]!);

/** Every class that sits in a non-subject compound of a selector whose subject is featureless. */
export function wholeSubtreeClasses(css: string): { cls: string; sel: string }[] {
  const out: { cls: string; sel: string }[] = [];
  postcss.parse(css).walkRules((r) => {
    const parent = r.parent as { type?: string; name?: string } | undefined;
    if (parent?.type === 'atrule' && /keyframes/i.test(parent.name ?? '')) return;
    for (const sel of splitTop(r.selector, ',')) {
      const cs = compounds(sel);
      if (cs.length < 2 || !featureless(cs[cs.length - 1]!)) continue;
      for (const c of cs.slice(0, -1)) for (const cls of classesOf(c)) out.push({ cls, sel: sel.trim() });
    }
  });
  return out;
}

// ── R-PERF-APP-CLASS-01: the same for the classes that flip on `.app`, the game's own root, and for a class written inside
// `:where()` / `:is()` / `:not()`, which keys the invalidation just the same (measured in Chromium, 2027-01-01).

/** The bodies of the top-level functional pseudo-classes of a compound, by name. */
function functions(c: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  for (let i = 0; i < c.length; i++) {
    const m = /^:([a-z-]+)\(/i.exec(c.slice(i));
    if (!m) continue;
    let depth = 1, j = i + m[0].length;
    const from = j;
    for (; j < c.length && depth > 0; j++) { if (c[j] === '(') depth++; else if (c[j] === ')') depth--; }
    out.push({ name: m[1]!.toLowerCase(), body: c.slice(from, j - 1) });
    i = j - 1;
  }
  return out;
}
/** A compound without its functional pseudo-classes. */
const bare = (c: string): string => functions(c).reduce((t, f) => t.replace(`:${f.name}(${f.body})`, ''), c);
/** Can the browser find the elements this compound may match by a class, id, attribute or tag? */
const keyed = (c: string): boolean => !featureless(bare(c)) || functions(c).some((f) => (f.name === 'is' || f.name === 'where')
  && splitTop(f.body, ',').every((b) => { const cs = compounds(b); return cs.length > 0 && keyed(cs[cs.length - 1]!); }));
/** Every class a piece of selector names, however deep inside a functional pseudo-class. */
const allClasses = (c: string): string[] => [...c.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)].map((m) => m[1]!);

/** As `wholeSubtreeClasses`, and it also sees classes inside functional pseudo-classes, on either side. */
export function wholeSubtreeClassesDeep(css: string): { cls: string; sel: string }[] {
  const out: { cls: string; sel: string }[] = [];
  postcss.parse(css).walkRules((r) => {
    const parent = r.parent as { type?: string; name?: string } | undefined;
    if (parent?.type === 'atrule' && /keyframes/i.test(parent.name ?? '')) return;
    for (const sel of splitTop(r.selector, ',')) {
      const cs = compounds(sel), last = cs[cs.length - 1];
      if (!last) continue;
      if (!keyed(last)) for (const cls of cs.slice(0, -1).flatMap(allClasses)) out.push({ cls, sel: sel.trim() });
      // `:where(.app.x .row > *)`: a whole selector inside the subject, with a bare subject of its own.
      for (const f of functions(last)) if (f.name === 'is' || f.name === 'where') out.push(...wholeSubtreeClassesDeep(`${f.body}{}`));
    }
  });
  return out;
}

const SRC = __dirname;
const files = (ext: RegExp): string[] =>
  (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => ext.test(f) && !/\.test\.tsx?$/.test(f));

/** The classes the game puts on <body> / <html>: from `body.x` selectors and from `document.body.classList` calls. */
function rootClasses(): Set<string> {
  const out = new Set<string>();
  for (const f of files(/\.css$/)) {
    for (const m of readFileSync(join(SRC, f), 'utf8').matchAll(/\b(?:body|html)((?:\.[a-zA-Z0-9_-]+|:not\(\.[a-zA-Z0-9_-]+\))+)/g)) {
      for (const c of m[1]!.matchAll(/\.([a-zA-Z0-9_-]+)/g)) out.add(c[1]!);
    }
  }
  for (const f of files(/\.tsx?$/)) {
    for (const m of readFileSync(join(SRC, f), 'utf8').matchAll(/document\.(?:body|documentElement)\.classList\.(?:add|toggle)\((['"])([a-zA-Z0-9_-]+)\1/g)) out.add(m[2]!);
  }
  return out;
}

describe('R-PHONE-DRAG-02: no class toggled on <body> keys a whole-subtree restyle', () => {
  it('the detector finds the shape that restyled the document on every pickup, and passes the fix', () => {
    expect(wholeSubtreeClasses('.roundrail-wrap.dragging, .roundrail-wrap.dragging * { cursor: grab }').map((x) => x.cls)).toEqual(['roundrail-wrap', 'dragging']);
    expect(wholeSubtreeClasses('.a > * { color: red } .b ::before { color: red } .c *:hover { color: red }').map((x) => x.cls)).toEqual(['a', 'b', 'c']);
    expect(wholeSubtreeClasses('body.dragging .row .card { transition: none } .a .b:hover { color: red }')).toEqual([]);
  });

  it('the collector sees the classes the game toggles on <body>', () => {
    const roots = rootClasses();
    for (const c of ['dragging', 'aiming', 'modalup']) expect(roots.has(c), c).toBe(true);
  });

  it('every stylesheet in the UI package is clean', () => {
    const roots = rootClasses();
    const bad: string[] = [];
    for (const f of files(/\.css$/)) {
      for (const { cls, sel } of wholeSubtreeClasses(readFileSync(join(SRC, f), 'utf8'))) {
        if (roots.has(cls)) bad.push(`${relative(SRC, join(SRC, f))}: .${cls} in "${sel}"`);
      }
    }
    expect(bad).toEqual([]);
  });
});

/** The classes that come and go on `.app`: every quoted one in Recruit's className, and every one a stylesheet tests for. */
function appClasses(): Set<string> {
  const out = new Set<string>();
  const src = readFileSync(join(SRC, 'Recruit.tsx'), 'utf8'), from = src.indexOf('className={`app$');
  expect(from, "Recruit's .app className").toBeGreaterThan(0);
  for (const m of src.slice(from, src.indexOf('onPointerDown', from)).matchAll(/['`} ] ([a-z][a-z-]*)(?=['`$ ])/g)) out.add(m[1]!);
  for (const f of files(/\.css$/)) {
    for (const m of readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.app((?:\.[a-zA-Z0-9_-]+|:(?:not|is|where)\([^()]*\))+)/g)) for (const c of allClasses(m[1]!)) out.add(c);
  }
  return out;
}

describe('R-PERF-APP-CLASS-01: no class that flips on .app keys a whole-game restyle', () => {
  const found = (css: string): string[] => wholeSubtreeClassesDeep(css).map((x) => x.cls);
  it('the detector sees through :where, :is and :not, and passes a subject the browser can find', () => {
    expect(found(".app.staged .lobbyrail * { pointer-events: none }")).toEqual(['app', 'staged', 'lobbyrail']);
    expect(found(".app .lobbyrail.railaway * { pointer-events: none }")).not.toContain('staged');
    expect(found(":where(.app:not(.combat) .zone[data-zone='tavern'] .row) > * { pointer-events: auto }")).toEqual(['app', 'combat', 'zone', 'row']);
    expect(found(':is(.app.x .y) > :not(.z) { color: red }')).toEqual(['app', 'x', 'y']);
    expect(found('.app :where(.a.x > *) { color: red }')).toContain('x');
    expect(found('.app.x :is(.a, .b) { color: red } .app.x :is(.a, button):hover { color: red } .app:not(.x) .row { color: red }')).toEqual([]);
    expect(found('.app.x :is(.a, *) { color: red }')).toContain('x');
  });

  it('the collector sees the classes the game toggles on .app', () => {
    const on = appClasses();
    for (const c of ['lobby', 'combat', 'staged', 'fighting', 'shaking', 'shaking-crit', 'done', 'combatout', 'combatin', 'viewing', 'spectating']) expect(on.has(c), c).toBe(true);
  });

  it('every stylesheet in the UI package is clean', () => {
    const on = appClasses(), bad: string[] = [];
    for (const f of files(/\.css$/)) for (const { cls, sel } of wholeSubtreeClassesDeep(readFileSync(join(SRC, f), 'utf8'))) if (on.has(cls)) bad.push(`${f}: .${cls} in "${sel}"`);
    expect(bad).toEqual([]);
  });
});
