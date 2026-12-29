import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-29',
  category: 'Balance',
  launcher: { about: { type: 'hero', id: 'tobin' } },
  text: 'New hero: The Storyteller. He starts the game with Fable, a small minion who can become one of 12 legends.',
  details: [
    'On turn 1, choose 1 of 3 adventures for Fable. Each has a goal, and a legend he becomes when you finish it.',
    'The goals and legends are rolled anew each game.',
    'Fable gains +1/+1 at the End of Turn until he Evolves.',
    'He has Ancients of his own.',
  ],
});
