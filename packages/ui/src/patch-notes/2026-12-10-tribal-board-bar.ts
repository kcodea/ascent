import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-10',
  category: 'Systems',
  text: 'Your Career now files a game under a tribe only when that tribe is most of your final board.',
  details: [
    'A tribe needs more than half of the board, such as 4 of 7.',
    'Minions that count as every type now count toward your tribe.',
    'A mixed board is not filed under any tribe. Games you already played keep the tribe they had.',
  ],
});
