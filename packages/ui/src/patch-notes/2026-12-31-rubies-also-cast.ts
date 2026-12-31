import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Balance',
  text: 'Hot Hands also counts the casts when a Ruby from your hand casts on a second minion.',
  details: [
    'This covers Fibbsy with the Ancient of Bonds, Redirection and Distillation.',
    'With the Ancient of Bonds, the casts on the minion next to it now count for Cavern Fiend and everything else that counts Rubies.',
  ],
});
