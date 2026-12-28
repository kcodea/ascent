import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-27',
  category: 'Systems',
  text: 'Summoned minions have a new animation: two lines of light draw the frame, the minion appears, and the light rolls away as smoke.',
  details: ['The light takes the color of the minion\'s type. A minion that counts as every type gets a soft rainbow.', 'It plays in the Shop, at End of Turn and in combat, on both sides.'],
});
