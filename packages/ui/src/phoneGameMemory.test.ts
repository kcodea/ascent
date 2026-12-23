/**
 * R-MOBILE-GAME-MEMORY-01 (owner 2026-12-17, the iPhone app: "It crashed again in a late round"). What a phone holds
 * through a whole game: no reverb convolvers, the light trip between Shop and fight, small copies of the big pictures,
 * and none of the menus' pictures. Desktop keeps all of them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./phoneArt', async (orig) => ({ ...(await orig<typeof import('./phoneArt')>()), LITE_ART: true }));
import { buildAudioFilterChain } from './fx/audioFilters';
import { createImageKeep } from './imageKeep';
import { PHONE_CSS_VARS, phonePublicCap } from './phoneArt';

const read = (f: string): string => readFileSync(join(__dirname, f), 'utf8');
const recruit = read('Recruit.tsx');
const cssFiles = (readdirSync(__dirname, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'));
const css = cssFiles.map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');

describe('a phone game stays light to the last round', () => {
  it('an effect with a reverb plays dry: no convolver is ever built', () => {
    let convolvers = 0;
    const node = () => ({ gain: { value: 1, setValueAtTime() {}, setValueCurveAtTime() {} }, connect: (d: unknown) => d, disconnect() {} });
    const a = { sampleRate: 48000, currentTime: 0, createGain: node, createConvolver: () => { convolvers++; return node(); }, createBuffer: () => ({ getChannelData: () => new Float32Array(1) }) };
    const chain = buildAudioFilterChain(a as unknown as BaseAudioContext, { reverbOn: true, reverb_size: 4.2, reverb_damping: 0.4 }, { t0: 0, durSec: 1, oneShot: true });
    expect(chain).toBeTruthy();
    expect(convolvers).toBe(0);
    const sfx = read('sfx.ts');
    expect(sfx).toContain('if (!LITE_ART && tail.reverbMix > 0 && reverbSec > 0) {');
    expect(sfx).toMatch(/if \(LITE_ART\) return; \/\/ no reverb on a phone[^\n]*\n\s*onAudioContextReady/);
  });

  it('the trip back to the Shop is one flattened picture, and no particle layer is built for it', () => {
    expect(recruit).toContain("VISTA_LAYERS.filter((n) => (PHONE_GPU ? n === 'shop' : n !== 'fore'))");
    expect(recruit).toContain("mountHeldArt(el, publicArt('vista-flat.webp'), vistaDrawnSize)");
    expect(recruit).toContain('{!PHONE_GPU && <div className="wipevista-dive wipevista-dive-fore">');
    for (const call of recruit.match(/^.*gateFx\.(?:warm|land|portal|edgeBloom)\(.*$/gm) ?? []) {
      const at = recruit.indexOf(call);
      expect(recruit.slice(at - 160, at + call.length), call).toContain('PHONE_GPU');
    }
    expect(read('touchUi.css')).toContain('html[data-touch-ui][data-phone-gpu] .wipevista .wipevista-flat { display: block; }');
  });

  it('every big picture a run draws has a phone copy, and the stylesheet never names the original outside its var', () => {
    for (const [name, rel] of PHONE_CSS_VARS) {
      expect(phonePublicCap(rel), rel).toBeGreaterThan(0);
      // Every mention of the file, in any stylesheet, sits inside a var() a phone re-points (plain or `?mask`).
      const esc = rel.replace(/[.]/g, '\\.');
      const bare = css.split(`${name}: url('/${rel}')`).join('').replace(new RegExp(`var\\(--[a-z0-9-]+, url\\('/${esc}(\\?mask)?'\\)\\)`, 'g'), '');
      expect(bare, `${name} ${rel}`).not.toContain(rel);
    }
    for (const f of ['transition-gate.webp', 'transition-poster.webp', 'playingboard-shadow.webp', 'playingboard-combat-shadow.webp']) expect(PHONE_CSS_VARS.map(([, r]) => r)).toContain(f);
  });

  it('starting a run lets go of the menus\' pictures and nothing else', () => {
    expect(recruit).toContain('releaseMenuArt();');
    const k = createImageKeep<string>(1000);
    k.set('/homescreen.webp', 'h', 300); k.set('/m1/frames/oval.webp', 'f', 100);
    expect(k.drop((u) => /homescreen/.test(u))).toBe(300);
    expect(k.has('/m1/frames/oval.webp')).toBe(true);
    expect(k.stats().bytes).toBe(100);
  });
});
