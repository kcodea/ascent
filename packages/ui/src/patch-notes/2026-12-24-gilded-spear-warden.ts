import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-24',
  category: 'Balance',
  text: 'A Gilded Spear Warden now has +8/+4 for every Spear Warden that died this game. It was +4/+2.',
  details: [
    'It counts deaths from before and after it was Gilded, and it keeps the double bonus when it Rises.',
    'Three copies no longer add their bonuses together. The Gilded card always has exactly double.',
  ],
});
