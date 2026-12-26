import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-25',
  category: 'Systems',
  text: 'Fixed a crash in Duos when you switched to your teammate\'s board and back. It could restart the game and undo what you bought that round.',
});
