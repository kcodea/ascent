import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// R-PERF-HAS-SUBJECT-01 (desktop jank pass 2026-10-20): a rule shaped `A:has(B) C` where C (the part the rule styles)
// has no class, id, tag or attribute (`:not(.card)`, `*`, `::before`) makes Blink restyle the WHOLE subtree of every
// element whose `:has()` state changes. `.app` and `<body>` carry `:has()` rules that change on nearly every commit, so
// one such rule (`.cardref:has(.plate-frosted) .cardref-inner > :not(.card)`, #2173) restyled the whole document
// (700-1,000 elements, 5-21 ms) on every buy, sell, play, hover and combat entry. Name what the rule styles instead.
//
// A BARE TAG is not a name either (2026-12-18, owner: "the game gets a bit more laggy and hitchy as i get further and
// further into the rounds"). Blink keeps ONE invalidation set for every `:has()` on the page: the subjects of all such
// rules together, applied to every ancestor up to <html> when an element that might change any `:has()` appears or
// leaves. A phone menu rule, `.ph-actions:has(.ph-phonecontinue) > .ph-modepick > img` (#3214), put `img` in that set,
// so the hits, deaths and damage numbers of a fight restyled every picture on the page (~310 elements, 35 times in one
// late fight). This test used to allow a tag.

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

/** The compounds of one complex selector, left to right. */
const compounds = (sel: string): string[] => splitTop(sel.replace(/\s*([>+~])\s*/g, ' ').trim(), ' ').filter(Boolean);

/** Every way the compound can match names a class, an id or an attribute (looking inside :is() / :where()). */
function named(compound: string): boolean {
  let bare = '';
  const groups: string[] = [];
  for (let i = 0; i < compound.length; i++) {
    const fn = /^:([a-z-]+)\(/.exec(compound.slice(i));
    if (!fn) { bare += compound[i]; continue; }
    let depth = 0;
    let end = i + fn[0].length - 1;
    for (; end < compound.length; end++) {
      if (compound[end] === '(') depth++;
      else if (compound[end] === ')' && --depth === 0) break;
    }
    if (fn[1] === 'is' || fn[1] === 'where') groups.push(compound.slice(i + fn[0].length, end));
    i = end;
  }
  if (/[.#[]/.test(bare)) return true;
  return groups.some((g) => splitTop(g, ',').every((alt) => named(compounds(alt).at(-1) ?? '')));
}

/** Every selector in the UI's stylesheets that puts `:has()` on an ancestor of a subject that names no class, id or attribute. */
export function featurelessHasSubjects(css: string): string[] {
  const bad: string[] = [];
  postcss.parse(css).walkRules((r) => {
    const parent = r.parent as { type?: string; name?: string } | undefined;
    if (parent?.type === 'atrule' && /keyframes/i.test(parent.name ?? '')) return;
    for (const sel of splitTop(r.selector, ',')) {
      const cs = compounds(sel);
      if (cs.length < 2) continue;
      if (!cs.slice(0, -1).some((x) => x.includes(':has('))) continue;
      if (!named(cs[cs.length - 1]!)) bad.push(sel.trim());
    }
  });
  return bad;
}

describe('R-PERF-HAS-SUBJECT-01: no :has() rule styles a featureless or bare-tag subject', () => {
  it('the detector catches the shape that restyled the whole document, and passes its fix', () => {
    expect(featurelessHasSubjects('.cardref:has(.plate-frosted) .cardref-inner > :not(.card) { filter: none }')).toHaveLength(1);
    expect(featurelessHasSubjects('body:has(.x) * { color: red }')).toHaveLength(1);
    expect(featurelessHasSubjects('.a:has(.b) ::before { color: red }')).toHaveLength(1);
    expect(featurelessHasSubjects('.cardref:has(.plate-frosted) .cardref-inner > .kwdefs { filter: none }')).toEqual([]);
    expect(featurelessHasSubjects('.ph-actions:has(.ph-phonecontinue) > .ph-modepick > img { width: 1px }')).toHaveLength(1);
    expect(featurelessHasSubjects('.a:has(.b) :is(.c, span) { color: red }')).toHaveLength(1);
    expect(featurelessHasSubjects('.a:has(.b) div.c, .a:has(.b) [data-x], .a:has(.b) .c::after { color: red }')).toEqual([]);
    expect(featurelessHasSubjects('.a:has(.b) :is(.c, .d) { color: red }')).toEqual([]);
    expect(featurelessHasSubjects('.a:has(.b) { color: red } .a .c:has(.d) { color: red }')).toEqual([]);
  });
  it('every stylesheet in the UI package is clean', () => {
    const files = (readdirSync(__dirname, { recursive: true }) as string[]).filter((x) => x.endsWith('.css'));
    expect(files.length).toBeGreaterThan(20);
    const bad: string[] = [];
    for (const f of files) {
      const path = join(__dirname, f);
      for (const sel of featurelessHasSubjects(readFileSync(path, 'utf8'))) bad.push(`${relative(__dirname, path)}: ${sel}`);
    }
    expect(bad).toEqual([]);
  });
});

// R-PERF-SIBLING-SUBJECT-01 (phone 60 fps pass 2026-12-22): `.rgp-endhp svg + *`, a match-history rule, put "any element
// next to any element" in Blink's universal sibling set. Adding a fight's boards then restyled all ~850 elements under
// `#stage` in one 80 ms frame. The compound before `+` / `~` or the one after it must name a class, an id or an attribute.
export function featurelessSiblings(css: string): string[] {
  const bad: string[] = [];
  postcss.parse(css).walkRules((r) => {
    const parent = r.parent as { type?: string; name?: string } | undefined;
    if (parent?.type === 'atrule' && /keyframes/i.test(parent.name ?? '')) return;
    for (const sel of splitTop(r.selector, ',')) {
      const parts = splitTop(sel.trim(), '+~');
      for (let i = 1; i < parts.length; i++) {
        const before = compounds(parts[i - 1]!).at(-1) ?? '';
        const after = compounds(parts[i]!)[0] ?? '';
        const last = compounds(parts.at(-1)!).at(-1) ?? '';
        const anything = (c: string): boolean => !named(c) && !/^[a-z]/i.test(c);
        if (!named(before) && anything(after) && anything(last)) bad.push(sel.trim());
      }
    }
  });
  return bad;
}

describe('R-PERF-SIBLING-SUBJECT-01: no sibling rule matches anything next to anything', () => {
  it('the detector catches the shape that restyled the whole stage, and passes its fix', () => {
    expect(featurelessSiblings('.rgp-endhp svg + * { margin-left: 1px }')).toHaveLength(1);
    expect(featurelessSiblings('.a > * ~ :not(.b) { color: red }')).toHaveLength(1);
    expect(featurelessSiblings('.rgp-endhp > svg:not(:first-child) { margin-left: 1px }')).toEqual([]);
    expect(featurelessSiblings('.a svg + svg, .a .b + *, .a > * + .c { color: red }')).toEqual([]);
  });
  it('every stylesheet in the UI package is clean', () => {
    const files = (readdirSync(__dirname, { recursive: true }) as string[]).filter((x) => x.endsWith('.css'));
    const bad = files.flatMap((f) => featurelessSiblings(readFileSync(join(__dirname, f), 'utf8')).map((sel) => `${f}: ${sel}`));
    expect(bad).toEqual([]);
  });
});
