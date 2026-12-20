import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Systems',
  text: 'Buffs to minions in the Shop look cleaner.',
  details: [
    'When Attack or Health reaches a milestone on a minion in the Shop, its medallion changes at once. Your own minions keep the animation.',
    'Contract Butcher, Market Tormentor, Enigma and Picnic no longer draw a dark ring around minions in the Shop.',
  ],
});
