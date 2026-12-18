// @vitest-environment jsdom
/**
 * HERO SELECT IN THE PARTY HOME's LANGUAGE (DEV switch "Party home (prototype)", owner 2026-11-02). With the switch on the
 * screen wears the shell's look (banners, pills, the mode line) and keeps every behaviour; with it off, nothing changes.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../renderedText.mount';
import { touchUi } from '../touchUi';
import { HeroSelect } from '../HeroSelect';
import { useGame } from '../store';
import { setPartyHome } from '../partyHome/partyHomeFlag';
import { setHeroShowcase } from './heroShowcaseFlag';
import { heroSelectEyebrow } from './heroSelectEyebrow';
import { pageFitZoom } from './HeroSelectPhSkin';

// A variable, so Vite does not rewrite the URL into a served asset.
const FLAG_ART = '../partyHome/ornaments/player-flag.webp';
const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');

let ui: Mounted | null = null;
// THE BANNER LAYOUT: what the touch UI (phones) still shows, and a DEV client with the showcase turned off.
beforeEach(() => { act(() => { setHeroShowcase(false); }); });
afterEach(() => { ui?.unmount(); ui = null; act(() => { setPartyHome(false); setHeroShowcase(true); }); });

const open = (on: boolean, pendingMode: 'gauntlet' | 'ascent' | 'practice' = 'ascent'): HTMLElement => {
  act(() => { setPartyHome(on); useGame.setState({ pendingMode, heroChoices: ['aster', 'warden', 'soren'], heroReroll: null, rankedEntry: null }); });
  ui = mount(<HeroSelect />);
  return ui.container;
};

describe('Hero Select, party home look', () => {
  it('switch off: the shipped screen, unchanged', () => {
    const el = open(false);
    expect(el.querySelector('.heroselect')!.classList.contains('phhs')).toBe(false);
    expect(el.querySelector('.hsback')!.textContent).toBe('← Main Menu');
    expect(el.querySelector('.hs-eyebrow')).toBeNull();
    expect(el.querySelector('.hcrod, .hcfoot')).toBeNull();
  });

  it('switch on: banners, a Back pill, the mode line; the same three heroes and the same title', () => {
    const el = open(true);
    const root = el.querySelector('.heroselect')!;
    expect(root.classList.contains('phhs')).toBe(true);
    expect(root.classList.contains('ph-tokens')).toBe(true); // the shell's tokens, by the kit's opt-in class
    const back = el.querySelector('.hsback')!;
    expect(back.textContent).toBe('‹Back');
    expect(back.getAttribute('aria-label')).toBe('Back to the home screen');
    expect(el.querySelector('.hs-eyebrow')!.textContent).toBe('Ascent');
    expect(el.querySelector('.hsprompt')!.textContent).toBe('Select Your Hero');
    expect(el.querySelectorAll('.herocard.big')).toHaveLength(3);
    expect(el.querySelectorAll('.herocard .hcrod')).toHaveLength(3);
    expect(el.querySelectorAll('.herocard .hcfoot')).toHaveLength(3);
  });

  it('R-PHONE-HERO-SHOWCASE-01: a phone has no Back, and its tiles are as tall together as the hero card', () => {
    const state = touchUi() as { small: boolean };
    const was = state.small;
    state.small = true;
    try {
      const el = open(true);
      expect(el.querySelector('.hsprompt')!.textContent).toBe('Select Your Hero');
      expect(el.querySelector('.hsback')).toBeNull();
    } finally { state.small = was; }
    const css = here('./heroShowcase.css');
    const rule = (sel: string) => css.split('\n').find((l) => l.startsWith(`html[data-touch-ui][data-touch-small] .heroselect${sel} {`)) ?? '';
    expect(rule('.hss .hss-tiles')).toContain('grid-row: 1;'); // the card's row alone
    expect(rule(':is(.hss, .hsb) .hss-confirm')).toContain('grid-area: 2 / 2'); // Select Hero under the card, not under the tiles
  });

  it('the Back pill still goes home', () => {
    const el = open(true);
    act(() => { el.querySelector('.hsback')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(useGame.getState().showTitle).toBe(true);
  });
});

describe('round 6', () => {
  const offer = (ids: string[]): HTMLElement => {
    act(() => { setPartyHome(true); useGame.setState({ pendingMode: 'ascent', heroChoices: ids, heroReroll: null, rankedEntry: null }); });
    ui = mount(<HeroSelect />);
    return ui.container;
  };
  it('the difficulty pill shows only when it tells the offers apart', () => {
    expect(offer(['indy', 'warden', 'soren']).querySelectorAll('.hcdiff')).toHaveLength(3); // Easy, Easy, Hard
    ui?.unmount();
    // Easy, Easy: no word shows. The LINE stays (empty), so the flags stand at the same height on every offer
    // (R-DUOS-HEROSELECT-TITLE-01: my teammate's Hero Select must not jump against mine).
    const same = [...offer(['indy', 'warden']).querySelectorAll('.hcdiff')];
    expect(same).toHaveLength(2);
    for (const d of same) { expect(d.textContent).toBe(''); expect(d.className).toBe('hcdiff hcdiff-out'); }
  });
  it("R-DUOS-HEROSELECT-TITLE-01: a watched screen may carry its own heading (the Duos teammate's choices); mine keeps Select Your Hero", () => {
    act(() => { setPartyHome(true); useGame.setState({ pendingMode: 'ascent', heroChoices: null, heroReroll: null, rankedEntry: null }); });
    const frame = { offer: ['indy', 'warden', 'soren'], picked: null, reroll: null, canReroll: false, mode: 'versus' as const };
    ui = mount(<HeroSelect watch={{ frame, fx: false, clock: 'none', title: "Your Teammate's Heroes" }} />);
    expect(ui.container.querySelector('.hsprompt')!.textContent).toBe("Your Teammate's Heroes");
    ui.unmount();
    ui = mount(<HeroSelect watch={{ frame, fx: false, clock: 'none' }} />);
    expect(ui.container.querySelector('.hsprompt')!.textContent).toBe('Select Your Hero');
    // The teammate layer is the one that passes it.
    expect(here('./HeroSelectWatch.tsx')).toContain(`...(teammate ? { title: "Your Teammate's Heroes" } : {})`);
  });
  it('R-HS-DIFF-OUT-01: the difficulty sits under the flag, and the power description is the light weight', () => {
    const root = offer(['indy', 'warden', 'soren']);
    const diffs = [...root.querySelectorAll('.hcdiff')];
    expect(diffs).toHaveLength(3);
    for (const d of diffs) {
      expect(d.closest('.herocard')).toBeNull();
      expect(d.parentElement!.classList.contains('hcslot')).toBe(true);
    }
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.herocard\.big \.hcpw \{[^}]*font-weight: 400/);
  });
  it('R-HS-POWER-FOCUS-01: rest shows name, medallions and power name + cost; hover hands the focus to the power', () => {
    const root = offer(['indy', 'warden', 'soren']);
    const card = root.querySelector('.herocard.big')!;
    expect(card.querySelector('.hchp .healthmedal')).not.toBeNull();
    expect(card.querySelector('.hcpw-title.hcname')).not.toBeNull();
    expect(card.querySelector('.hcpw-titlecost')).not.toBeNull();
    // The difficulty sits ABOVE the flag: the first thing in its slot.
    expect(root.querySelector('.hcslot')!.firstElementChild!.classList.contains('hcdiff-out')).toBe(true);
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(card.querySelector('.hcpw-focus .hcpw-fbody')).not.toBeNull();
    expect(css).toMatch(/\.hcpw > :is\(\.hcpw-body, \.hclock\) \{ opacity: 0; position: absolute;/);
    // The rest face sits lower, the hover face higher (owner 2026-11-07: "bring the hero name section down and the hero power
    // description section up").
    expect(css).toContain(':is(.hcname:not(.hcpw-title), .hchp, .hcpw-head) { translate: 0 calc(100cqi * 55 / 784); }');
    expect(css).toMatch(/\.hcpw-focus \{[^}]*bottom: calc\(100cqi \* 230 \/ 784 - 4px\)/);
    // A divider between the power's name and its cost, in both faces (owner 2026-11-07).
    expect(css).toMatch(/\.hcpw-head \.hccost \{[^}]*border-left: 1px solid/);
    expect(css).toMatch(/\.hcpw-fbody \{ display: block; max-width: 82%;/); // owner 2026-11-07: "reduce the width ... by 25%", then "widen it 7%"
    expect(css).not.toMatch(/\.hcpw-titlecost::before/); // the hover face has no divider (owner 2026-11-07: "remove this divider")
    // The power's name is blue, its cost gold (owner 2026-11-07).
    expect(css).toContain('.heroselect.phhs .herocard.big .hcpw-head b { color: #7cc4ff; --ol-r: 0.75px; --ol-c: #000;'); // + its round outline (R-OUTLINE-ROUND-01)
    expect(css).toContain(':is(.hcpw-head .hccost, .hcpw-titlecost) { color: var(--ui-title, #ffd98a); }');
    expect(css).toMatch(/\.hcpw-focus \{[^}]*opacity: 0;/);
    expect(css).toMatch(/\.herocard\.big:is\(:hover, :focus-visible, \.tt-on\) \.hcpw-focus \{ opacity: 1; \}/);
    expect(css).toMatch(/\.herocard\.big:is\(:hover, :focus-visible, \.tt-on\) :is\(\.hcname:not\(\.hcpw-title\), \.hchp, \.hcpw-head\) \{ opacity: 0; \}/);
  });
  it('R-HS-POWER-STATS-01: the hover face keeps the Health and Armor at the top of the flag', () => {
    const root = offer(['indy', 'warden', 'soren']);
    const card = root.querySelector('.herocard.big')!;
    const top = card.querySelector('.hchp.hcstats-top');
    expect(top, 'a second stats row for the hover face').not.toBeNull();
    expect(top!.querySelector('.healthmedal')).not.toBeNull();
    expect(top!.textContent).toBe(card.querySelector('.hchp:not(.hcstats-top)')!.textContent);
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.hchp\.hudpill-hp\.hcstats-top \{ top: calc\(100cqi \* 40 \/ 784\); bottom: auto;[^}]*opacity: 0;/);
    expect(css).toContain('.herocard.big:is(:hover, :focus-visible, .tt-on) .hchp.hudpill-hp.hcstats-top { opacity: 1; }');
  });
  it('R-HS-PICK-REST-FACE-01: once a hero is picked no flag takes the pointer, so the travelling copy keeps its rest face', () => {
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    // The flag's one hit layer is .hcfoot; while the ceremony runs it must be off, or the copy under the cursor matches :hover.
    expect(css).toContain('.heroselect.phhs.hsc-active .herocard.big > .hcfoot { pointer-events: none; }');
  });
  it('R-HS-POWER-STATS-02: the hover stats stand on a static navy fade that rides their crossfade', () => {
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const m = css.match(/\.hchp\.hudpill-hp\.hcstats-top::before \{([^}]*)\}/);
    expect(m, 'a fade behind the hover stats').not.toBeNull();
    expect(m![1]).toMatch(/z-index: -1/);
    expect(m![1]).toMatch(/linear-gradient\(180deg, rgba\(14, 29, 74, 0\.9\d?\) 0%/);
    expect(m![1]).not.toMatch(/animation|transition/);
    // R-HS-POWER-STATS-03: the gem Health look's rotated stud must not leak into the fade.
    expect(m![1]).toMatch(/transform: none; rotate: none; border: 0;/);
    expect(m![1]).toMatch(/box-shadow: none/);
    expect(css).toContain('.hchp.hudpill-hp.hcstats-top { isolation: isolate; }');
  });
  it('every hero name is whole, and every power is on the card (no hover needed)', () => {
    const css = here('./heroSelectPh.css');
    const name = css.slice(css.indexOf('.hcname.hudpill-name {'));
    expect(name.slice(0, name.indexOf('}'))).toMatch(/white-space: normal/);
    expect(name.slice(0, name.indexOf('}'))).not.toMatch(/ellipsis/);
    expect(css).toMatch(/\.hcbelow > :is\(\.hcpw, \.hcmeta\) \{[^}]*opacity: 1/);
    expect(offer(['keshi', 'indy']).textContent).toContain('Keshi the Protector');
  });
  it('fits itself when the browser ignored the page scale, and only then', () => {
    expect(pageFitZoom(true, 2337, 844)).toBeCloseTo(0.361, 3);
    expect(pageFitZoom(true, 2337, 2337)).toBe(1); // the viewport meta did its job
    expect(pageFitZoom(false, 2337, 844)).toBe(1); // no page scale in play
    expect(pageFitZoom(true, Number.NaN, 844)).toBe(1);
  });
});

describe('the cleanup pass', () => {
  it('hover is lighting only and nothing draws an underline', () => {
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]*:(?:hover|active)[^{}]*)\{([^}]*)\}/g)) {
      expect(m[2]!.replace(/(?:transform|translate|scale): none;?/g, ''), m[1]).not.toMatch(/\b(?:transform|translate|scale):/);
    }
    expect(css).toMatch(/\.hsprompt::after \{ content: none; \}/);
    expect(css).not.toMatch(/divider\.webp/);
  });
});

describe('the mode line', () => {
  it('R-HS-CENTRE-01: the portrait and text sit on the flag\'s centre line, never a one-sided inset', () => {
    // The card is a column with align-items: center, which centres each child's MARGIN box: a one-sided horizontal margin
    // on a banner child shifts it half that margin off the flag (owner 2026-11-06: "these are off center").
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = css.split('}').map((r) => r.split('{')).filter((p) => p.length === 2) as [string, string][];
    const inset = rules.filter(([sel]) => /\.herocard\.big\s*>\s*(?::is\([^)]*\.hc(?:frame|below)|\.hc(?:frame|below))/.test(sel));
    expect(inset.length).toBeGreaterThan(0);
    for (const [sel, body] of inset) {
      expect(body, sel).not.toMatch(/(^|[;\s])margin-(left|right)\s*:/);
    }
    expect(inset.some(([, body]) => /margin-inline\s*:\s*auto/.test(body))).toBe(true);
  });

  it('R-HS-WASH-01: the hover wash fades to nothing inside the cloth, never a box edge', () => {
    // owner 2026-11-07: "when highlighting a flag, ther is a glow with hard edges that shows".
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const washes = [...css.matchAll(/\.herocard\.big::after \{([^}]*)\}/g)].map((m) => m[1]!);
    const last = washes[washes.length - 1]!;
    expect(last).toMatch(/inset: calc\(100cqi \* 96 \/ 784\) calc\(100cqi \* 58 \/ 784\)/);
    expect(last).toMatch(/radial-gradient\(closest-side[^;]*0\) 100%\)/);
  });

  it('names the game the pick is for', () => {
    const base = { ranked: false, rankedDuos: false, watching: false };
    expect(heroSelectEyebrow({ ...base, mode: 'lobby', ranked: true })).toBe('Ranked');
    expect(heroSelectEyebrow({ ...base, mode: 'versus', rankedDuos: true })).toBe('Ranked Duos');
    expect(heroSelectEyebrow({ ...base, mode: 'versus' })).toBe('Versus');
    expect(heroSelectEyebrow({ ...base, mode: 'practice' })).toBe('Practice');
    expect(heroSelectEyebrow({ ...base, mode: 'gauntlet', gauntletStage: 3 })).toBe('Gauntlet: Dragons');
    expect(heroSelectEyebrow({ ...base, mode: 'gauntlet' })).toBe('Gauntlet');
    expect(heroSelectEyebrow({ ...base, mode: 'lobby', ranked: true, watching: true })).toBe('Watching: Ranked');
  });
});

describe('rules', () => {
  it('the skin is lazy and keeps to the UI rules', () => {
    expect(here('../HeroSelect.tsx')).toMatch(/= lazy\(loadPhSkin\)/);
    const css = here('./heroSelectPh.css');
    expect(css).not.toMatch(/cursor:/);
    expect(css).not.toMatch(/infinite/);
    // Every rule is scoped to the new look (or the curtain / corner buttons it styles while the look is on).
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((r) => r.split('{')[0]!.trim()).filter((r) => r && !r.startsWith('@') && !r.startsWith('from') && !r.startsWith('to'))) {
      expect(sel, sel).toMatch(/phhs|\.hsc-curtain\.ph|\.hcrod|\.hcfoot|\.hsph-bd|\.hsback-arrow|^\.heroselect/);
    }
    expect(here('./heroSelectEyebrow.ts')).not.toMatch(/—|\s--\s|\b(Oath|climb)\b/);
  });
});

describe('the flag matches the play flag', () => {
  it('R-HS-FADE-01: the portrait fade is the play screen flag\'s fade, exactly', () => {
    // The same eased foot fade the play flag had (its live mask was its --foot alone). The play flag retired with the
    // showcase card (2026-11-24), so its --foot is pinned here as the literal it was in partyHome.css (`.ph-cardwrap .ph-art`),
    // copied before that rule was deleted ...
    const foot = (css: string, sel: RegExp): string => sel.exec(css.replace(/\/\*[\s\S]*?\*\//g, ''))![1]!.replace(/\s+/g, ' ').trim();
    const play = 'linear-gradient(180deg, #000 46%, rgb(0 0 0 / 0.96) 51%, rgb(0 0 0 / 0.85) 57%, rgb(0 0 0 / 0.66) 64%, rgb(0 0 0 / 0.42) 72%, '
      + 'rgb(0 0 0 / 0.2) 80%, rgb(0 0 0 / 0.06) 88%, transparent 96%)';
    const hsCss = here('./heroSelectPh.css');
    const hs = foot(hsCss, /\.herocard\.big :is\(\.hcframe-art, \.hcframe-pow\) \{ inset: 0; width: 100%;[^}]*--foot: ([^;]*);/);
    expect(hs).toBe(play);
    // ... over the same box: the cloth's width (667 of 784) by 844 of the flag's 1321 units, framed at 50% 14%.
    expect(hsCss).toMatch(/\.herocard\.big > \.hcframe \{ aspect-ratio: 667 \/ 844; \}/);
    expect(hsCss).toMatch(/:is\(\.hcframe-art, \.hcframe-pow\) \{ inset: 0; width: 100%; object-position: 50% 14%;/);
  });

  it('R-HS-HIT-01: the box is click-through and the painted flag, traced, takes the pointer', async () => {
    const css = here('./heroSelectPh.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.heroselect\.phhs \.herocard\.big \{ pointer-events: none; \}/);
    const m = /\.herocard\.big > \.hcfoot \{ pointer-events: auto;\s*clip-path: polygon\(([^)]*)\)/.exec(css);
    expect(m).not.toBeNull();
    const poly = m![1]!.split(',').map((p) => p.trim().split(/\s+/).map((v) => parseFloat(v)) as [number, number]);
    const inside = ([x, y]: [number, number]): boolean => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const { default: sharp } = await import('sharp');
    const { data, info } = await sharp(fileURLToPath(new URL(FLAG_ART, import.meta.url))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let solid = 0, solidIn = 0, empty = 0, emptyIn = 0;
    for (let y = 0; y < info.height; y += 4) for (let x = 0; x < info.width; x += 4) {
      const a = data[(y * info.width + x) * 4 + 3]!;
      const hit = inside([((x + 0.5) / info.width) * 100, ((y + 0.5) / info.height) * 100]);
      if (a >= 200) { solid++; if (hit) solidIn++; } else if (a <= 8) { empty++; if (hit) emptyIn++; }
    }
    expect(solidIn / solid, 'painted flag outside the hit shape').toBeGreaterThan(0.99);
    expect(emptyIn / Math.max(1, solidIn + emptyIn), 'clear pixels inside the hit shape').toBeLessThan(0.04);
  });
});
