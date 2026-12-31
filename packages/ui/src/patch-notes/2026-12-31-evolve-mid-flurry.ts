import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Systems',
  text: 'A minion that Evolves on the first attack of a Flurry now makes the second attack as its new form.',
  details: [
    'Its new keywords and effects count for that second attack.',
    'Fixed an evolving minion sometimes showing its new art too early in combat.',
    'Fixed a minion that Evolved in combat showing its old art when you returned to the Shop.',
  ],
});
