import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Balance',
  text: 'Bug fix: the Dawnclaw rune now counts your multipliers at Start of Combat.',
  details: [
    'Uron makes it trigger an extra time, and so does a second copy of the rune.',
    'Sylus makes each of those Echoes fire an extra time.',
  ],
  launcher: { about: { type: 'rune', id: 'rune_dawnclaw' } },
});
