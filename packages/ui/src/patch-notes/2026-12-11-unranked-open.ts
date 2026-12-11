import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-11',
  category: 'Systems',
  text: 'Unranked is open. It is the same game as Ranked, against the same kind of opponents, and your rank never moves.',
  details: [
    'Find it on the Unranked tab at Play.',
    'You face players near your own rank, just like Ranked.',
    'Leaving an Unranked game costs nothing.',
  ],
  launcher: { kind: 'gameplay' },
});
