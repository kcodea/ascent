import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-25',
  category: 'Systems',
  text: 'New hero: Tobin Tallow. He starts the game with Pip, a 1/1 minion with a random Quest and a random reward.',
  details: [
    'Each time Pip completes a Quest, it gets a different one next turn.',
    'His hero power, Tagalong, gives Pip a new Quest for 1 Gold.',
    'His Ancients are Quests of their own.',
  ],
});
