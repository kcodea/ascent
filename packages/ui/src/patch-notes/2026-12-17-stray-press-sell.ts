import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-17',
  category: 'Systems',
  text: 'A mouse slip while you drag a card no longer sells a minion by accident.',
  details: [
    'If your mouse button lets go for a split second and grabs a different minion, that minion springs back to its place instead of selling.',
    'Playing a minion and selling it right away works as before, however fast you are.',
  ],
});
