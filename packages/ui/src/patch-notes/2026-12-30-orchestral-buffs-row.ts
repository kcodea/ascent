import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-30',
  category: 'Systems',
  text: 'The Buffs panel now counts how many times your Orchestral minions have improved.',
  details: [
    'Click your hero portrait to see it. Orchestral x4 means they have improved 4 times this game. A Gilded improve counts as 2.',
    'It counts up during combat, and shows on your opponent\'s Buffs panel too.',
  ],
});
