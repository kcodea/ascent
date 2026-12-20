import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Systems',
  text: 'iPhone app: dragging a card up from your hand no longer swipes you out of the game.',
  details: [
    'During a game it takes two swipes up from the bottom to leave the app. Menus still take one.',
    'The screen stays on while you are in a game.',
    'This needs the new version of the app itself, not just the game update.',
  ],
});
