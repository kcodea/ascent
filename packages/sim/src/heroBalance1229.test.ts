/** HERO BALANCE 2026-12-29 (R-HEROBAL-01): the plain numbers. The behaviour changes have their own suites. */
import { describe, expect, it } from 'vitest';
import { createRun, getHero, heroPowerText } from './index';

describe('hero balance, owner 2026-12-29', () => {
  it('armor: Hunch 15, Ayse 18, Underdweller 23, Gorr 25, Membrance 20', () => {
    expect(['hunch', 'cia', 'underdweller', 'gorr', 'membrance'].map((id) => getHero(id).armor)).toEqual([15, 18, 23, 25, 20]);
  });
  it('the powers print the new numbers', () => {
    const text = (id: string): string => heroPowerText(createRun(3, id));
    expect(text('hunch')).toContain('**2 Gold**');
    expect(text('brackus')).toContain('**65 Gold**');
    expect(text('cia')).toContain('Buy **2** Enchanted cards');
    expect(text('merrin')).toContain('Every **10** friendly deaths');
    expect(text('pete')).toBe('Every **2** Refreshes, your **2** right-most Shop minions are from the tier above your Shop tier.');
  });
});
