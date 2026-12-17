import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Systems',
  text: 'Fixed: Time Capsule now pays only if it did not die in the last combat. If it died, it tries again next turn.',
});
