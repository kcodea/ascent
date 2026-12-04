/**
 * END OF GAME HEALTH (owner 2026-12-03: "add the health + armor (if they had any) the player had at the end of the game").
 * The game page's header fact for the record's own seat: its Health, plus its Armor when it had any, with the game's own
 * heart and armor icons. A knocked-out player ended on 0. Its own small module so the Career page (which keeps the game
 * view lazy) can build the fact without pulling the view into its first chunk.
 */
import type { ReactNode } from 'react';
import type { MatchDetails } from '@game/sim';
import { Icon } from '../Icon';

export function endHealthFacts(record: MatchDetails | null | undefined): { label: string; value: ReactNode; tip: string }[] {
  const self = record?.seats.find((s) => s.self);
  if (!self) return [];
  return [{
    label: 'Final Health',
    value: <span className="rgp-endhp"><Icon name="heartPill" />{self.health}{self.armor > 0 && <><Icon name="armor" />{self.armor}</>}</span>,
    tip: self.armor > 0 ? `${self.health} Health and ${self.armor} Armor at the end of the game` : `${self.health} Health at the end of the game`,
  }];
}
