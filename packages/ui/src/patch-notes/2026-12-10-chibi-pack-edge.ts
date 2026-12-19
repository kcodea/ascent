import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-10',
  category: 'Systems',
  text: 'Fixed the thin dark edge that still showed beside the Chibi Pack when you open it.',
  details: [
    'The dark inside of a pack now follows the shape of its wrapper, so it never shows past the art at the sides.',
  ],
});
