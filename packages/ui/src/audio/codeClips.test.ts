import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { HERO_ATTACK_STYLES } from '../heroBlast/heroAttackStyle';
import { ATTACK_FX_CLIPS, CARD_FX_CLIPS, CODE_FX_CLIPS } from './codeClips';

/** Re-run the scan `codeClips.ts` is a snapshot of: every `'fx/<slug>'` literal in a non-test source file whose clip
 *  is in `audio/fx/`, split by where it is named: inside a `hero<Style>/` folder (that attack style's own clips), inside a
 *  card's own folder (`CARD_DIRS`) or anywhere else (shared). The pack shop and pack opener are skipped (`MENU_ONLY_DIRS`): menu screens that never run in a fight,
 *  so a phone decodes their clips when they first play there, not ahead of every fight. */
const MENU_ONLY_DIRS = [path.join('progression', 'packShop'), path.join('progression', 'packOpening'), 'storyScroll'];
/** Folders that are one card's effect: the clips they name are that card's own (R-BRAKKA-CUT-01). A folder can belong to
 *  more than one card id (Flashover's fuse also plays on the Flashover Suulo evolves into, R-FX-FLASHOVER-FUSE-01). */
const CARD_DIRS: Readonly<Record<string, readonly string[]>> = {
  cleanCut: ['dw_brakka'],
  dawnclawWrap: ['b2_dawnclaw'],
  gallowsAxe: ['s6_u_gallows'],
  pickyChoice: ['d3_choosey', 's6_d3_choosey'],
  grimSkull: ['grim'],
  tankerForge: ['dw3_tankerchief', 's6_dw3_tankerchief'], // both copies of him (R-TANKERCHIEF-FORGE-01)
  jensenGift: ['jenkins'],
  executeFx: ['venom', 'labexperiment', 'b2_raven', 'b2_tort'], // every minion that has Execute or gives it (R-FX-EXECUTE-THROUGH-01)
  flashoverFuse: ['d2_flashover', 'd2_flashover_lit'],
  overflow: ['u3_squatimus', 'u3_bicyclebob', 'monk', 'rune_crowded_crypt', 's6_rune_overflow', 'rune_overflow'],
  rachelHorns: ['dm_radrachel'],
  studyCast: ['quickstudy', 'd3_studioussteven', 's6_dm_voxus'], // the spell and the minions that name it (R-FX-QUICK-STUDY-01); any other caster decodes it on the first cast
  lanternCast: ['lanternofsouls', 'anubis', 'watcher', 'u3_hierophant', 's6_u_haunted'],
  coreShard: ['nexuscore'], // Nexus's Core
  bookClap: ['fronttoback', 's6_fronttoback'], // the spell and the season's own copy of it (R-FX-FRONT-TO-BACK-01); a minion that casts it decodes it on the first cast
  swapPortal: ['displacement'], // Darah has no card: her first Swap decodes it at boot (warmSwapPortal)
  runeforgeBreak: ['runeforge'], // no card: the Runeforge's own scene, decoded once one is on offer (`FORGE_CLIPS`)
  rebirthReturn: ['dw_exgalloper', 'rune_rebirth'], // the minion that has Rebirth and the rune that gives it (R-REBIRTH-FX-01); any other giver decodes it on the first one
  spinWhip: ['s6_b_spinetail'],
  redRake: ['b4_hawg', 'b4_eatah', 's6_rune_aggressive'], // the cards and runes that play Red Rake (RED_RAKE_CARDS, RED_RAKE_RUNES); a pointer source would make these shared
  shopStirFight: ['ce3_accretionwarden', 'ce3_orbitkeeper', 'ce3_shootingstar', 'dm_butcher', 'dm_curator', 'dm_hank', 'dm_hungerling', 'dm_malphas', 'dm_tormentor', 'dw_aleus', 's6_dm_stanley'], // the minions that buff the Shop in a fight (R-SHOP-STIR-02)
};
function scan(): { shared: string[]; byStyle: Record<string, string[]>; byCard: Record<string, string[]> } {
  const root = path.join(__dirname, '..');
  const bank = new Set(fs.readdirSync(path.join(__dirname, 'fx')).map((f) => f.replace(/\.(mp3|wav)$/, '')));
  const shared = new Set<string>();
  const by: Record<string, Set<string>> = {}, card: Record<string, Set<string>> = {};
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!MENU_ONLY_DIRS.includes(path.relative(root, p))) walk(p); }
      else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && p !== path.join(__dirname, 'codeClips.ts')) {
        const top = path.relative(root, p).split(path.sep)[0]!;
        const style = /^hero([A-Z][A-Za-z0-9]*)$/.exec(top)?.[1]?.toLowerCase();
        for (const m of fs.readFileSync(p, 'utf8').matchAll(/['"`]fx\/([A-Za-z0-9_-]+)['"`]/g)) {
          if (!bank.has(m[1]!)) continue;
          if (style) (by[style] ??= new Set()).add(`fx/${m[1]}`);
          else if (Object.prototype.hasOwnProperty.call(CARD_DIRS, top)) for (const id of CARD_DIRS[top]!) (card[id] ??= new Set()).add(`fx/${m[1]}`);
          else shared.add(`fx/${m[1]}`);
        }
      }
    }
  };
  walk(root);
  const lists = (r: Record<string, Set<string>>): Record<string, string[]> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [...v].sort()]));
  return { shared: [...shared].sort(), byStyle: lists(by), byCard: lists(card) };
}

describe('CODE_FX_CLIPS / ATTACK_FX_CLIPS (R-TOUCH-AUDIO-QUALITY-01, R-AUDIO-PREWARM-ATTACKS-01)', () => {
  it('match a fresh scan of the source (update codeClips.ts with these lists when it fails)', () => {
    const s = scan();
    expect([...CODE_FX_CLIPS].sort()).toEqual(s.shared);
    expect(Object.fromEntries(Object.entries(ATTACK_FX_CLIPS).map(([k, v]) => [k, [...v].sort()]))).toEqual(s.byStyle);
    expect(CARD_FX_CLIPS).toEqual(s.byCard);
  });

  it('every minion that has Execute or gives it brings the Execute sounds (R-FX-EXECUTE-THROUGH-01)', () => {
    const ids = Object.values(CARD_INDEX).filter((c) => c.keywords?.includes('V') || /Execute/.test(c.text ?? '')).map((c) => c.id).sort();
    expect(ids).toEqual([...CARD_DIRS.executeFx!].sort());
  });

  it('every attack folder with clips is a real hero-attack style (so the prewarm can find it by style)', () => {
    for (const style of Object.keys(ATTACK_FX_CLIPS)) expect(HERO_ATTACK_STYLES as readonly string[], style).toContain(style);
  });
});
