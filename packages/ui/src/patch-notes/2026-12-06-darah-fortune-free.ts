import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-06',
  category: 'Balance',
  text: 'Darah with the Ancient of Fortune: the minion you Swap into the Shop is free to buy back again.',
  details: [
    'It cost 2 Gold to buy back. It now costs 0 Gold.',
  ],
  launcher: { about: { type: 'hero', id: 'darah' } },
});
