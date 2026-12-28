import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-28',
  category: 'Balance',
  text: 'Seven Undead minions changed.',
  details: [
    'Bicycle Bob: Overflow gives +2/+2 (was +1/+1) and improves by +2/+2.',
    'Squatimus: Overflow gives your minions +4/+4 (was +3/+3).',
    'Loxley: Overflow gives +10/+10 to your 2 highest-health minions (was 1).',
    'Gipsie: gives your minions +4/+5 (was +3/+4).',
    'Gulaag is 4/3 (was 1/1). Keeper Rodrick is 7/3 (was 4/7). Gallows is 7/4 (was 9/6).',
  ],
});
