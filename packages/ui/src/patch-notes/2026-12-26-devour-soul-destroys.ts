import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-26',
  category: 'Balance',
  text: 'Devour Soul now destroys the minion, so its Echo and other death effects trigger.',
  details: [
    'It reads: Destroy a friendly minion and give its stats to a random friendly minion.',
    'Huntsman, Gravedigger, Last Rites and Open Grave all count it. A minion with Rise or Rebirth comes back.',
  ],
});
