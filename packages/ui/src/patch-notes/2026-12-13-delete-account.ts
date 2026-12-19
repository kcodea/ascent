import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-13',
  category: 'Systems',
  text: 'You can now delete your account from Settings, under Account.',
  details: [
    'Nothing is erased for 14 days. Until then the same place in Settings shows the date and a Keep my account button.',
    'After 14 days your name, rank, progress, Aether, skins, packs, friends, messages, guides and saved game are erased for good.',
    'Boards you have already played stay in the game for other players to fight, with your name removed.',
  ],
});
