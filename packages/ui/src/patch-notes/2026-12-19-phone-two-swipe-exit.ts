import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Systems',
  text: 'iPhone app: dragging a card up from your hand no longer swipes you out of the game.',
  details: [
    'It now takes two swipes up from the bottom to leave the app, wherever you are in it.',
    'The screen stays on while you are in a game.',
    'This needs the new version of the app itself, not just the game update.',
  ],
});
