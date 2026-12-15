import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Balance',
  text: 'New Cascades spell: Again!',
  details: [
    'Again! is a Tier 3 spell that costs 1 Gold.',
    'Cast it on a Quest minion that has granted its Reward. Its Quest starts over and can be completed again.',
    'It works on Gilded Quest minions. It does not change stats.',
    'Cast on a minion with no Quest, the spell is used and does nothing. It cannot be cast on a Quest still in progress.',
    'Suulo: the Quest text now says Shop spells. What it counts did not change.',
  ],
});
