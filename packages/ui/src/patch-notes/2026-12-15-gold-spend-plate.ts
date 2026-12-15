import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Systems',
  text: 'Gold spend counters are now a plate that fills with gold.',
  details: [
    'The number on the plate is the Gold you still need to spend. It counts down.',
    'The plate glows when the Gold you hold is enough to trigger it.',
  ],
});
