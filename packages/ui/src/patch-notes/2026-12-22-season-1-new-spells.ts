import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-22',
  category: 'Balance',
  text: "Season 1 adds two new Shop spells: Bloodletting and Engrave.",
  details: [
    "Bloodletting (Tier 6, 1 Gold): Deal 1 damage to your minions, then give them +2/+2.",
    "Engrave (Tier 6, 4 Gold): Engrave a friendly minion for the next combat.",
  ],
});
