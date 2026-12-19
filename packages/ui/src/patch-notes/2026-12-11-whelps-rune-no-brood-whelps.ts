import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-11',
  category: 'Balance',
  text: 'The Whelps rune no longer counts Shouts from Brood Whelps.',
  details: ['Every other Shout still counts toward the next Brood Whelp.'],
  launcher: { about: { type: 'rune', id: 'rune_whelps' } },
});
