/**
 * A FINGERPRINT of the card sets: each set's pool (card ids in order), each set's rune ids (Basic and Epic, in forge
 * order), and a stable hash of every card def in the global index.
 *
 * Two readers, one implementation:
 *  - `packages/tools/src/set-pool-fixture.ts` writes it to `fixtures/originMainPools.json`. It is run on a clean
 *    `origin/main` tree (this file and the script are copied there), never on a feature branch.
 *  - `setsUnchangedFromMain.test.ts` builds it from the working tree and compares.
 *
 * Pure: no Node APIs, no randomness, so the same content gives the same fingerprint anywhere.
 */

/** JSON with object keys sorted, so two defs that differ only in key order hash the same. `undefined` fields vanish. */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
}

/** cyrb53 over the stable JSON, as 14 hex digits. Not cryptographic: it only has to notice a changed def. */
export function defHash(def: unknown): string {
  const s = stableStringify(def);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

export interface SetFingerprint {
  /** Every drawable card id, in pool order (order seeds the Shop). */
  pool: string[];
  /** Basic rune ids a run in this set can be offered, in `RUNES` order. */
  basicRunes: string[];
  /** Epic rune ids a run in this set can be offered, in `EPIC_RUNES` order. */
  epicRunes: string[];
}
export interface PoolFingerprint {
  /** Where it was taken (a commit), for the reader. Not compared. */
  source: string;
  sets: Record<string, SetFingerprint>;
  /** id -> hash of every card def in the global index (pools, tokens, gifts, archive). */
  defs: Record<string, string>;
}

export function fingerprintPools(o: {
  source: string;
  setIds: readonly string[];
  poolIds: (setId: string) => readonly string[];
  runeIds: (setId: string) => { basic: readonly string[]; epic: readonly string[] };
  cards: readonly { id: string }[];
}): PoolFingerprint {
  const sets: Record<string, SetFingerprint> = {};
  for (const id of o.setIds) {
    const r = o.runeIds(id);
    sets[id] = { pool: [...o.poolIds(id)], basicRunes: [...r.basic], epicRunes: [...r.epic] };
  }
  const defs: Record<string, string> = {};
  for (const c of o.cards) defs[c.id] = defHash(c);
  return { source: o.source, sets, defs };
}
