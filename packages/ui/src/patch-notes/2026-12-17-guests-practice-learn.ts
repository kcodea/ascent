import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-17',
  category: 'Systems',
  text: 'Guests can play Practice and Learn. Every other mode now needs a free account.',
  details: [
    'Signing in takes an email address and a code. There is no password.',
    'Signing in with a new email keeps your guest progress.',
    'If you had a Ranked game under way as a guest, you can finish it. The result counts once you sign in.',
  ],
});
