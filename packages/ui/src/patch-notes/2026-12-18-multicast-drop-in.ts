import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-18',
  category: 'Systems',
  text: 'A spell that casts again now shows it. A copy of the spell comes down onto the minion for every extra cast.',
  details: [
    'This covers anything that makes a Shop spell you play cast again on the same spot, like Yazzus, Nimbus and Mirrorwing.',
    'Each extra cast has its own landing and its own sound, so you can count them.',
    'A spell with no target drops its copy in the middle of your board, and it lands again on each minion it changed.',
  ],
});
