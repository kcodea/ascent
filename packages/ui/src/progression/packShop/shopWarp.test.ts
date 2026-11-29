import { describe, expect, it } from 'vitest';
import { WARP_FRAG, WARP_VERT } from './shopWarp';

/** `uniform [precision] type name;` declarations, by name. */
function uniforms(src: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of src.matchAll(/uniform\s+(?:(highp|mediump|lowp)\s+)?\w+\s+(\w+)\s*;/g)) out.set(m[2]!, m[1] ?? '');
  return out;
}

describe('the pulse warp filter (R-PROG-PACK-16)', () => {
  it('declares every uniform it shares with its vertex stage at the same explicit precision (a mismatch fails the link and the whole shop vanishes)', () => {
    const v = uniforms(WARP_VERT), f = uniforms(WARP_FRAG);
    const shared = [...f.keys()].filter((k) => v.has(k));
    expect(shared).toEqual(expect.arrayContaining(['uInputSize', 'uOutputFrame']));
    for (const k of shared) {
      expect(f.get(k), k).toBe('highp');
      expect(v.get(k), k).toBe('highp');
    }
  });
});
