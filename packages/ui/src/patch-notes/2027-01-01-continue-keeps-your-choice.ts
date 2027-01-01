import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-01',
  category: 'Systems',
  text: 'Fixed The Storyteller being asked to choose an adventure again each time you continued a game.',
  details: ['Guardian no longer gets an extra Epic Runeforge when you continue a game after turn 8.'],
});
