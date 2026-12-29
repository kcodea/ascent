/** Which words of a rules text are new (Patch Notes, R-PATCHNOTES-CARDS-01). */
const WORD = /(<[^>]*>)|([^\s<]+)/g;
const norm = (w: string): string => w.replace(/^[(.,:;]+|[).,:;]+$/g, '');
const words = (html: string): string[] => [...html.matchAll(WORD)].flatMap((m) => (m[2] ? [norm(m[2])] : []));
/** `html` with every word that is not in `old` wrapped in `<strong class="pnnew">` (both are rendered rules text). */
export function markChanged(html: string, old: string): string {
  const a = words(old), b = words(html);
  // the longest run of words both share, in order
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const kept = new Set<number>();
  for (let i = 0, j = 0; i < a.length && j < b.length;) { if (a[i] === b[j]) { kept.add(j); i++; j++; } else if (len[i + 1]![j]! >= len[i]![j + 1]!) i++; else j++; }
  let at = 0;
  return html.replace(WORD, (m, tag: string | undefined) => { if (tag) return m; const j = at++; return kept.has(j) ? m : `<strong class="pnnew">${m}</strong>`; })
    .replace(/<\/strong>(\s+)<strong class="pnnew">/g, '$1');
}
