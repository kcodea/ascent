import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Balance',
  text: 'Fixed: War Colt now buffs a Griff in your hand after Griff has been summoned.',
  details: [
    'A minion summoned from your hand as a copy stays in your hand, so hand buffs still reach it for the rest of the fight.',
    'The copy on the board does not get those hand buffs.',
  ],
});
