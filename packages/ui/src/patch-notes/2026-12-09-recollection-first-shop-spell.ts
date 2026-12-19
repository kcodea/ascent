import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-09',
  category: 'Systems',
  text: 'Recollection now copies the first Shop spell you cast each turn, even if you cast a Gift first.',
  details: ['The same fix applies to every "first spell this turn" effect.'],
});
