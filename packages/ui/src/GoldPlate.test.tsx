import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GoldPlate, goldPlateModel } from './GoldPlate';
import { stepProgress } from './cardText';
import { CARD_INDEX } from '@game/content';

describe('the Gold plate (R-TEXT-GOLD-PLATE-01)', () => {
  it('counts the Gold left DOWN while the fill counts up', () => {
    expect(goldPlateModel(13, 15)).toMatchObject({ left: 2, rest: 13, fill: 13 / 15 });
    expect(goldPlateModel(7, 35)).toMatchObject({ left: 28, fill: 0.2 });
    expect(goldPlateModel(0, 6)).toMatchObject({ left: 6, fill: 0 });
  });

  it('a full meter fired: at rest it is the reset, empty with the whole count to go', () => {
    expect(goldPlateModel(15, 15)).toMatchObject({ left: 15, rest: 0, fill: 0 });
  });

  it('is ready only when the Gold in hand finishes it, and never when the Gold in hand is unknown', () => {
    expect(goldPlateModel(13, 15, 3).ready).toBe(true);
    expect(goldPlateModel(13, 15, 2).ready).toBe(true);
    expect(goldPlateModel(13, 15, 1).ready).toBe(false);
    expect(goldPlateModel(13, 15).ready).toBe(false);
  });

  it('draws the Gold left as its one number and says both counts to a screen reader', () => {
    const html = renderToStaticMarkup(<GoldPlate have={13} need={15} held={3} name="Acid" />);
    expect(html).toContain('data-left="2"');
    expect(html).toContain('goldplate ready');
    expect(html).toContain('Acid: 2 more Gold to spend, 13 of 15 spent');
    expect(html).toMatch(/gp-num[^>]*>2</);
    expect(html).not.toContain('13/15');
  });

  it('every card with a Gold spend meter is flagged for the plate, and no other meter is', () => {
    const goldCards = Object.values(CARD_INDEX).filter((d) => d.effects.some((e) => e.on === 'goldSpent' && (e.params as { every?: number } | undefined)?.every !== undefined));
    expect(goldCards.length).toBeGreaterThan(0);
    for (const d of goldCards) {
      const sp = stepProgress(d.id, { goldTick: 1, goldSpentTurn: 1 });
      // A card with an earlier meter (a Quest, an Avenge) keeps that one; a Gold meter that IS returned must be flagged.
      if (sp && !sp.quest && !sp.avenge && !sp.turns) expect(sp.gold, d.id).toBe(true);
      expect(stepProgress(d.id, {}), `${d.id} in combat`).not.toMatchObject({ gold: true });
    }
  });
});
