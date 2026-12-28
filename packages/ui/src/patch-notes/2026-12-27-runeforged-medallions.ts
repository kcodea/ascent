import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-27',
  category: 'Systems',
  text: 'New Attack and Health medallions: swords for Attack and hearts for Health, growing at every milestone.',
  details: [
    'Milestones are unchanged: 50, 150, 500, 2,000 and 5,000.',
    'Steel, gold, magenta, indigo, then crystal. Both stats share the same ring, so they always match.',
    'The numbers have a thin dark outline, so they are easier to read.',
    'On the board, both medallions sit slightly closer to the middle of the minion, so they never cover a neighbour\'s number.',
  ],
});
