// @vitest-environment jsdom
/** R-MEDALLION-NUMBER-EDGE-01: the medallion numbers have a thin dark outline with a hard lower edge, on one switch. */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { getMilestoneFrameConfig, MILESTONE_FRAME_DEFAULTS, resetMilestoneFrameConfig, setMilestoneFrameValue, SPEC } from './milestoneFrameConfig';

const css = readFileSync('packages/ui/src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const on = (): boolean => document.documentElement.hasAttribute('data-msnum-edge');
afterEach(() => resetMilestoneFrameConfig());

describe('the original grey badge switch', () => {
  it('ships off; on, it swaps the art of the plain badge only, for both stats, from files that exist', () => {
    const root = document.documentElement;
    expect(root.hasAttribute('data-ms-plain-original')).toBe(false);
    setMilestoneFrameValue('plainOriginal', 1);
    expect(root.hasAttribute('data-ms-plain-original')).toBe(true);
    for (const stat of ['atk', 'hp']) {
      expect(root.style.getPropertyValue(`--ms-plain-${stat}`)).toContain(`frames/milestone-${stat}-1-original.webp`);
      expect(readFileSync(`apps/web/public/frames/milestone-${stat}-1-original.webp`).length).toBeGreaterThan(1000);
    }
    const tiers = [...css.matchAll(/html\[data-ms-plain-original\] \.badge[^{]*data-milestone='(\d)'/g)].map((m) => m[1]);
    expect(tiers).toEqual(['1', '1', '1']);
    setMilestoneFrameValue('plainOriginal', 0);
    expect(root.hasAttribute('data-ms-plain-original')).toBe(false);
  });
});

describe('the badge position sliders', () => {
  it('move Attack and Health separately, in both directions, as a share of the badge; the shipped place is unchanged', () => {
    const at = (v: string): string => document.documentElement.style.getPropertyValue(v);
    const all = (): string[] => ['--ms-atk-x', '--ms-atk-y', '--ms-hp-x', '--ms-hp-y'].map(at);
    expect(all()).toEqual(['0%', '0%', '0%', '0%']);
    setMilestoneFrameValue('atkX', 6);
    setMilestoneFrameValue('hpY', -3);
    expect(all()).toEqual(['10%', '0%', '0%', '-5%']);
    expect(css).toMatch(/\.card \.badge\.atk \{ translate: var\(--ms-atk-x, 0%\) var\(--ms-atk-y, 0%\); \}/);
    expect(css).toMatch(/\.card \.badge\.hp \{ translate: var\(--ms-hp-x, 0%\) var\(--ms-hp-y, 0%\); \}/);
  });
});

describe('the number\'s edge', () => {
  it('ships on, and the switch turns it off and on again at once', () => {
    const { numEdge, numEdgeThick, numOutlineOpacity, numEdgeDrop, numDropOpacity } = MILESTONE_FRAME_DEFAULTS;
    expect([numEdge, numEdgeThick, numOutlineOpacity, numEdgeDrop, numDropOpacity]).toEqual([1, 51, 38, 63, 38]); // the owner's dials
    expect(on()).toBe(true);
    setMilestoneFrameValue('numEdge', 0);
    expect(on()).toBe(false);
    setMilestoneFrameValue('numEdge', 1);
    expect(on()).toBe(true);
  });
  it('the switch is at the top of the Milestone Badges panel', () => {
    expect(SPEC.controls[1]).toMatchObject({ key: 'numEdge', kind: 'toggle', onValue: 1, offValue: 0 });
  });
  it('the 0 to 100 slider sets how far the lower edge drops: 50 is the first version, 0 leaves only the outline', () => {
    const at = (): string => document.documentElement.style.getPropertyValue('--ms-ledge');
    expect(at()).toBe('1.89px');
    setMilestoneFrameValue('numEdgeDrop', 50);
    expect(at()).toBe('1.5px');
    expect(SPEC.controls.slice(2, 6).map((c) => [c.key, c.min, c.max, c.step])).toEqual(['numEdgeThick', 'numOutlineOpacity', 'numEdgeDrop', 'numDropOpacity'].map((k) => [k, 0, 100, 1]));
    setMilestoneFrameValue('numEdgeDrop', 0);
    expect(at()).toBe('0px');
    setMilestoneFrameValue('numEdgeDrop', 100);
    expect(at()).toBe('3px');
  });
  it('thickness, outline opacity and edge opacity each move their own part only', () => {
    const at = (): string[] => ['--ms-edge', '--ms-edge-c', '--ms-ledge-c'].map((v) => document.documentElement.style.getPropertyValue(v));
    const solid = 'rgba(11, 9, 16, 1)';
    setMilestoneFrameValue('numOutlineOpacity', 100);
    setMilestoneFrameValue('numDropOpacity', 100);
    setMilestoneFrameValue('numEdgeThick', 50);
    expect(at()).toEqual(['1.1px', solid, solid]);
    setMilestoneFrameValue('numEdgeThick', 100);
    expect(at()).toEqual(['2.2px', solid, solid]);
    setMilestoneFrameValue('numOutlineOpacity', 0);
    expect(at()).toEqual(['2.2px', 'rgba(11, 9, 16, 0)', solid]);
    setMilestoneFrameValue('numDropOpacity', 50);
    const a = Number(at()[2]!.match(/([\d.]+)\)$/)![1]);
    expect(1 - (1 - a) ** 4).toBeCloseTo(0.5, 2); // four copies deep adds up to the half asked for
  });
  it('changes only what is around the digits: no size, colour or position', () => {
    const body = css.match(/html\[data-msnum-edge\] \.badge:not\(\[data-milestone='0'\]\) > \.value \{([^}]*)\}/)![1]!;
    expect([...body.matchAll(/(?:^|;)\s*([\w-]+)\s*:/g)].map((m) => m[1])).toEqual(['--ol-r', '--ol-c', '--ol-ring', 'text-shadow']);
  });
  it('off is the look from before it: the plain soft shadow and its values are untouched', () => {
    setMilestoneFrameValue('numEdge', 0);
    const c = getMilestoneFrameConfig();
    expect([c.numStrokeW, c.numShadowX, c.numShadowY, c.numShadowBlur, c.numShadowOpacity]).toEqual([0, 0, 1, 4.5, 1]);
    expect(css).toMatch(/\.badge:not\(\[data-milestone='0'\]\) > \.value \{[^}]*text-shadow: var\(--msnum-shadow-x/);
  });
});
