import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Systems',
  text: 'Equipment can now target the minion that holds it.',
  details: [
    'If the minion is a legal target, you can pick it. Fetch can use Treat Bag on itself.',
    'Before, only a few Equipment allowed this.',
  ],
});
