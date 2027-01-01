/**
 * WHAT A RUN START HANDED OUT IS NEVER HANDED OUT AGAIN BY A RESUME (R-PERSIST-02, player report 2027-01-01: "storyteller
 * initial quest selection screen pops up on every game resume for that match"). `deserialize` lays a save over a fresh run
 * of the same hero, and a save omits a field the run has cleared, so a used-up offer or booking used to come back.
 */
import { describe, expect, it } from 'vitest';
import { createRun, deserialize, HEROES, reduce, serialize, type RunState } from './index';

const resume = (s: RunState): RunState => deserialize(serialize(s));
const SEED = 7;

/** Close whatever is open, then play on to the next Shop phase. The player cannot lose. */
function nextTurn(from: RunState): RunState {
  let s: RunState = { ...from, resolve: 9999, maxResolve: 9999 };
  const wave = s.wave;
  for (let i = 0; i < 40 && !(s.wave > wave && s.phase === 'recruit'); i++) {
    const before = s;
    if (s.discover) s = reduce(s, { type: 'discover', index: 0 });
    else if (s.runeforgeOffer) s = reduce(s, { type: 'skipRuneforge' });
    else if (s.phase === 'combat') s = reduce(s, { type: 'resolveCombat' });
    else s = reduce(s, { type: 'faceOmen' });
    if (s === before) throw new Error(`stuck on turn ${s.wave} (${s.phase})`);
  }
  return s;
}
const closeForges = (from: RunState): RunState => {
  let s = from;
  while (s.runeforgeOffer) s = reduce(s, { type: 'skipRuneforge' });
  return s;
};

describe('R-PERSIST-02: a resume never repeats a run-start offer or booking', () => {
  it('The Storyteller: once the adventure is picked, it is not offered again and the Quest stands', () => {
    const picked = reduce(createRun(SEED, 'tobin', 'lobby'), { type: 'buyQuest', index: 0 });
    expect(picked.story?.picked).toBe(0);
    const back = resume(picked);
    expect(back.questOffer).toBeUndefined();
    expect(reduce(back, { type: 'buyQuest', index: 1 })).toBe(back);
    expect(back.board).toEqual(picked.board);
  });

  it('The Storyteller: a choice still open is still open after a resume, with the same three adventures', () => {
    const s = createRun(SEED, 'tobin', 'lobby');
    expect(s.questOffer).toHaveLength(3);
    expect(resume(s).questOffer).toEqual(s.questOffer);
  });

  it('Guardian: his Epic Runeforge stays booked for turn 8 across a resume, and opens once', () => {
    let s = createRun(SEED, 'runeguard');
    while (s.wave < 7) s = nextTurn(s);
    s = nextTurn(resume(s));
    expect(s.wave).toBe(8);
    expect(s.runeforgeOffer?.length ?? 0, 'the power visit on turn 8').toBeGreaterThan(0);
    while (s.wave < 10) s = nextTurn(s);
    for (let i = 0; i < 2; i++) {
      s = nextTurn(resume(closeForges(s)));
      expect(s.runeforgeOffer, `no extra Runeforge on turn ${s.wave}`).toBeUndefined();
    }
  });

  // Facts of the run that are never used up, so a save always carries them.
  const KEPT = new Set(['story', 'nexus', 'ciaSuit', 'heroEpicForgeBooked']);
  it('every hero: a field only that hero starts with does not return once the run has cleared it', () => {
    const keysOf = HEROES.map((h) => ({ id: h.id, keys: Object.entries(createRun(SEED, h.id, 'lobby')).filter(([, v]) => v !== undefined).map(([k]) => k) }));
    const count = new Map<string, number>();
    for (const { keys } of keysOf) for (const k of keys) count.set(k, (count.get(k) ?? 0) + 1);
    const back: string[] = [];
    for (const { id, keys } of keysOf) {
      for (const k of keys.filter((key) => count.get(key)! < HEROES.length && !KEPT.has(key))) {
        const cleared = { ...createRun(SEED, id, 'lobby'), [k]: undefined } as RunState;
        if ((resume(cleared) as unknown as Record<string, unknown>)[k] !== undefined) back.push(`${id}: ${k}`);
      }
    }
    expect(back, 'take this field from the save in `deserialize`, or list it in KEPT if it is never used up').toEqual([]);
  });
});
