import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-30',
  category: 'Balance',
  text: 'Orchestral minions now improve by their own amount, whichever one improves them.',
  details: [
    'Conductor and Symphony always improve by +2/+2. Before, selling Phil Harmonic improved them by only +1/+1.',
    'Phil Harmonic always improves by +1/+1. Before, Conductor and Symphony improved him by +2/+2.',
    'A Gilded Orchestral minion improves them twice.',
  ],
});
