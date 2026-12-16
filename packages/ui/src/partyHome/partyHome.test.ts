import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODE_FAMILIES, PARTY_MODES, familyOf, modeHasSettings, partyFamilies, partyModeOf, partyModes } from './partyModes';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');

describe('party home prototype', () => {
  it('every kit name the party home files import is exported by the kit (a missing export crashed START once)', async () => {
    const kit = await import('./kit');
    const files = ['./PartyHome.tsx', './ModeOptions.tsx', './PhPrompts.tsx', './shell/PhFriends.tsx'];
    for (const f of files) {
      const m = here(f).match(/import \{([^}]+)\} from '(?:\.\/kit|\.\.\/kit)';/);
      if (!m) continue;
      for (const name of m[1]!.split(',').map((x) => x.trim()).filter(Boolean)) {
        expect(kit, `${f} imports ${name}`).toHaveProperty(name);
      }
    }
  }, 60_000); // the kit's showcase card pulls the rank + title chain: a cold import takes ~20 s in the node environment
  it('lists every mode, hiding Versus and dev-only modes when their flags are off', () => {
    expect(partyModes({ versus: true, dev: true }).map((m) => m.id)).toEqual(PARTY_MODES.map((m) => m.id));
    const prod = partyModes({ versus: false, dev: false }).map((m) => m.id);
    expect(prod).toEqual(['ranked', 'unranked', 'practice', 'gauntlet', 'learn', 'learnancients']);
  });
  it('sizes the party by mode: one card solo, two for Ranked Duos, four for the group modes', () => {
    expect(partyModeOf('ranked').slots).toBe(1);
    expect(partyModeOf('duos').slots).toBe(2);
    expect(partyModeOf('group').slots).toBe(4);
    expect(partyModeOf('duos').ranked && partyModeOf('ranked').ranked).toBe(true);
  });
  it('is on in every production build, and lazy (R-PH-PRODUCTION-01)', () => {
    const flag = here('./partyHomeFlag.ts');
    expect(flag).toMatch(/if \(!import\.meta\.env\.DEV\) return true;/);
    expect(here('../Title.tsx')).toMatch(/= lazy\(\(\) => import\('\.\/partyHome\/PartyHome'\)\)/);
    expect(here('../MenuSidebar.tsx')).toMatch(/= lazy\(\(\) => import\('\.\/partyHome\/shell\/PhPageChrome'\)\)/);
  });
  it('keeps to the UI rules: no native tooltips, no bare cursor, no em dashes in player text, no looping animation', () => {
    const tsx = ['./PartyHome.tsx', './ModeOptions.tsx', './PhPrompts.tsx', './kit/index.tsx', './shell/PhTopNav.tsx', './shell/PhFriends.tsx', './shell/PhRail.tsx', './shell/PhSocial.tsx', './shell/PhModeDrawer.tsx'].map(here).join('\n');
    const css = [here('./partyHome.css'), here('./kit/kit.css'), here('./shell/shell.css'), here('./shell/rail.css')].join('\n');
    // A native tooltip is `title=` on an intrinsic (lower-case) element; the kit's own `title` props are fine.
    expect(tsx).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/);
    expect(css).not.toMatch(/cursor:(?!\s*var\(--cursor-)/); // only the shared game-cursor variables (CLAUDE.md)
    // The one sanctioned loop is the picked nav section's wisps and motes, in its own file (kit/aura.css, owner 2026-12-11).
    expect(css).not.toMatch(/infinite/);
    const strings = [...tsx.matchAll(/'([^'\n]*)'/g), ...PARTY_MODES.flatMap((m) => [[m.desc, m.desc], [m.label, m.label]])].map((x) => x[1] ?? '');
    for (const s of strings) { expect(s).not.toMatch(/—|\s--\s/); expect(s).not.toMatch(/\b(Oath|climb)\b/i); }
  });
});

describe('mode families (owner 2026-11-04: fewer top tabs, sub-modes on the side)', () => {
  it('the top row is five families and every mode belongs to exactly one', () => {
    // Owner 2026-12-02: Ranked, Unranked, Versus, Gauntlet, Learn (Practice moved into Learn).
    expect(MODE_FAMILIES.map((f) => f.label)).toEqual(['Ranked', 'Unranked', 'Versus', 'Gauntlet', 'Learn']);
    for (const m of PARTY_MODES) expect(MODE_FAMILIES.filter((f) => f.subs.some((x) => x.id === m.id))).toHaveLength(1);
    expect(familyOf('vduos').id).toBe('versus');
  });
  it('a build without Versus keeps Ranked (Solo only) and drops the Versus family', () => {
    const fams = partyFamilies(partyModes({ versus: false, dev: false }));
    expect(fams.map((f) => f.id)).toEqual(['ranked', 'unranked', 'gauntlet', 'learn']);
    expect(fams[0]!.subs.map((x) => x.id)).toEqual(['ranked']);
  });
  it('a family with sub-modes has a settings tab', () => {
    expect(modeHasSettings('ranked')).toBe(true);
    expect(modeHasSettings('gauntlet')).toBe(true);
  });
  it('Learn lists its two lessons and Practice as side-panel options (owner 2026-11-16, Practice 2026-12-02), all reachable', () => {
    const learn = MODE_FAMILIES.find((f) => f.id === 'learn')!;
    expect(learn.subs).toEqual([{ id: 'learn', label: 'Ascent' }, { id: 'learnancients', label: 'Ancients' }, { id: 'practice', label: 'Practice' }]);
    expect(modeHasSettings('learn') && modeHasSettings('learnancients') && modeHasSettings('practice')).toBe(true);
    expect(partyFamilies(partyModes({ versus: false, dev: false })).find((f) => f.id === 'learn')!.subs.length).toBe(3);
    const home = here('./PartyHome.tsx');
    expect(home).toMatch(/case 'learn': onStart = \(\) => startTutorial\(LEARN_ASCENT\)/);
    expect(home).toMatch(/case 'learnancients': onStart = \(\) => startTutorial\(LEARN_ANCIENTS\)/);
  });
});

describe('mode bar 2026-12-02 (R-PH-MODE-BAR-01): Ranked, Unranked, Versus, Gauntlet, Learn; Practice inside Learn', () => {
  it('the bar order is exactly Ranked, Unranked, Versus, Gauntlet, Learn', () => {
    expect(partyFamilies(partyModes({ versus: true, dev: false })).map((f) => f.label)).toEqual(['Ranked', 'Unranked', 'Versus', 'Gauntlet', 'Learn']);
  });
  it('Practice is a Learn sub-mode and keeps its options panel and start path', () => {
    expect(familyOf('practice').id).toBe('learn');
    expect(partyModeOf('practice').options).toBe(true);
    const home = here('./PartyHome.tsx');
    expect(home).toContain("{mode.id === 'practice' && <>{group('Practice options')}<PracticePanel /></>}");
    expect(home).toContain("case 'practice':");
    expect(home).toContain('onStart = startPracticeThroughGate;');
  });
  it('Unranked (R-UNRANKED-01): no rating, START launches the current trial through the gate, the panel shows the trial', () => {
    const u = partyModeOf('unranked');
    expect(u.ranked).toBe(false);
    expect(modeHasSettings('unranked')).toBe(true);
    const home = here('./PartyHome.tsx');
    expect(home).toContain("case 'unranked': {");
    expect(home).toContain('onStart = () => startUnrankedThroughGate(trial.id);');
    expect(home).toContain("{mode.id === 'unranked' && <>{group(currentTrial()?.rankedTable ? 'Unranked' : 'Location Trial')}<UnrankedPanel trial={currentTrial()} /></>}");
    expect(home).not.toContain("note = 'Coming soon.'");
    // A saved game waiting: START asks before an Unranked game replaces it, as Practice does.
    expect(home).toContain("mode.id === 'practice' || mode.id === 'unranked'");
    const gate = here('../locationReveal/startPractice.ts');
    expect(gate).toMatch(/export function startUnrankedThroughGate[\s\S]*startUnranked\(trialId\)[\s\S]*'entry', \{ reveal: revealForPending \}/);
  });
  it('UNRANKED IS OPEN (owner 2026-12-11: "okay let\'s put unranked in"): one switch; while off the tab is locked and START cannot launch; on, START opens the hero pick', async () => {
    const sim = await import('@game/sim');
    expect(sim.UNRANKED_OPEN).toBe(true);
    const home = here('./PartyHome.tsx');
    // The tab: locked (greyed out, the reason on hover, no native tooltip), with the "coming soon" line.
    expect(home).toContain("if (m.id === 'unranked' && !UNRANKED_OPEN) return UNRANKED_SOON;");
    expect(home).toContain("const UNRANKED_SOON = 'Unranked is coming soon.';");
    // START: off, and its action does nothing, ahead of the trial launch.
    const block = home.slice(home.indexOf("case 'unranked': {"), home.indexOf("case 'learn':"));
    expect(block.indexOf('if (!UNRANKED_OPEN) { startOk = false;')).toBeGreaterThan(-1);
    expect(block.indexOf('if (!UNRANKED_OPEN)')).toBeLessThan(block.indexOf('startUnrankedThroughGate'));
    // The switch still guards every other door (the gate and the store), so turning it off closes them all.
    expect(here('../locationReveal/startPractice.ts')).toContain('if (!UNRANKED_OPEN) return;');
    expect(here('../store.ts')).toContain('if (!trial || !UNRANKED_OPEN) return;');
    // Open: the store opens a three-hero pick for the standard game, with no ranked entry.
    const { startUnrankedThroughGate } = await import('../locationReveal/startPractice');
    const { useGame } = await import('../store');
    const before = useGame.getState();
    void startUnrankedThroughGate;
    useGame.getState().startUnranked(sim.currentTrial()!.id);
    const after = useGame.getState();
    expect(after.pendingTrial).toBe(sim.STANDARD_UNRANKED_ID);
    expect(after.pendingMode).toBe('lobby');
    expect(after.heroChoices).not.toBe(before.heroChoices);
    expect(after.heroChoices).toHaveLength(3);
  }, 60_000);
  it('the Unranked panel paints no looping animation and no bare cursor (CLAUDE.md)', () => {
    const css = here('./partyHome.css');
    const block = css.slice(css.indexOf('UNRANKED: THE LOCATION TRIAL'));
    expect(block).not.toMatch(/infinite/);
    expect(block).not.toMatch(/cursor:\s*pointer/);
    expect(here('./ModeOptions.tsx')).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/); // a native tooltip on an HTML tag
  });
  it('Ranked has no line under the tabs (that space is kept for the weekly leaderboard)', () => {
    expect(partyModeOf('ranked').desc).toBe('');
  });
});

describe('tab changes (owner 2026-11-04: no scrollbar wobble, a gentle entrance)', () => {
  const css = readFileSync(fileURLToPath(new URL('./kit/kit.css', import.meta.url)), 'utf8');
  it('the page host never shows a bar and the old host rise is off under the shell', () => {
    expect(css).toMatch(/:is\(\.lbpage, \.modepick\.sb-host\) \{ scrollbar-width: none; \}/);
    expect(css).toMatch(/\.lbpage\.hop > :not\(\.msb\):not\(\.mbd\)[^{]*\{ animation: none; \}/);
  });
  it('a nav press never waits on a frame: no view transition anywhere in the shell', () => {
    for (const f of ['./shell/PhTopNav.tsx', './PartyHome.tsx']) {
      expect(readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).not.toMatch(/startViewTransition|phSwap\(/);
    }
  });
  it('the shared entrance is transform and opacity only, and fills backwards only', () => {
    expect(css).toMatch(/@keyframes phk-in \{ from \{ opacity: 0; transform: translateY\([^;]*; \} \}/);
    expect(css).toMatch(/animation: phk-in [^;]* backwards;/);
  });
});

describe('one steady backdrop (owner 2026-11-04: the old background must never flash)', () => {
  const read = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
  it('only Game mounts the backdrop: no page, chrome or home brings its own', () => {
    for (const f of ['./PartyHome.tsx', './shell/PhBookNav.tsx']) expect(read(f)).not.toMatch(/PhBackdrop|MenuBackdrop/);
    expect(read('./shell/PhPageChrome.tsx')).not.toMatch(/<PhBackdrop|<MenuBackdrop|import \{ (?:PhBackdrop|MenuBackdrop)/);
    expect(read('../Game.tsx')).toMatch(/PhSteady && \(shellMenus/);
  });
  it('the grounds under it are cleared in the eager stylesheet', () => {
    const css = read('../styles.css');
    expect(css).toMatch(/\.titlescreen\.ph-clear \{ background: none;/);
    expect(css).toMatch(/html\[data-ph-shell\] :is\(\.lbpage, \.modepick\.sb-host\) \{ background: none; \}/);
  });
});

describe('one back rule (owner 2026-11-04)', () => {
  it('Esc goes through the shell history', () => {
    const read = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
    expect(read('../GameMenu.tsx')).toMatch(/phBack\(\)/);
  });
});


describe('R-PH-RAIL-05: the mode panel\'s plates keep their top padding (owner 2026-12-11)', () => {
  it('a field or segment plate that follows another block is padded on top as on its sides', () => {
    const css = here('./shell/rail.css');
    const zero = css.indexOf('.ph-settings.phr-mode > * + :is(.phk-seg, .phk-field, .ph-rankplate');
    const fix = css.indexOf('html[data-ph-shell][data-ph-rail] .ph-settings.phr-mode > * + :is(.phk-seg, .phk-field) { padding-top: calc(12 * var(--phu)); }');
    expect(zero).toBeGreaterThan(-1);
    // Same specificity as the rule that zeroes it, so it must come LATER in the file to win.
    expect(fix).toBeGreaterThan(zero);
  });
});
