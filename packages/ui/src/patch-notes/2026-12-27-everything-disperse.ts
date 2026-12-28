import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-27',
  category: 'Balance',
  text: "Everything's Disperse now needs a different friendly minion. It can no longer give its stats to itself.",
  details: ['It cannot target another Everything either.'],
});
