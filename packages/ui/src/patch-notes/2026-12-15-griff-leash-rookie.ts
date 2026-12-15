import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Balance',
  text: 'Cascades balance: a Gilded Griff hits harder, Leash has a limit, and Rookie finishes sooner.',
  details: [
    'Griff, Gilded: it is summoned from hand with double stats.',
    'Leash can no longer return a Gilded minion to your hand. It costs 1 Gold (was 3).',
    'War Thane: now Flurry and "Rally: gain +4/+4 permanently" (was Flurry and Ward).',
    'Rookie: the Quest is 6 Rubies (was 10).',
  ],
});
