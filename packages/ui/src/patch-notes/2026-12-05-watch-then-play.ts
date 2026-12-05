import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Systems',
  text: 'Fixed: after watching a live game, starting your own game could put the home screen on top of your Hero Select.',
  details: [
    'Starting a game now closes any game you were watching.',
    'A watched game that ends later never pulls you out of your own game.',
  ],
});
