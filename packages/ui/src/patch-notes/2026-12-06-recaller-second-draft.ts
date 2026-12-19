import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-06',
  category: 'Balance',
  text: 'Recaller now copies Second Draft. Second Draft can no longer return Recaller to your hand.',
  details: [
    'Recaller used to skip Second Draft. It now copies it like any other Shop spell.',
    'Second Draft reads: Return a friendly non-Gilded minion to your hand (except for Recaller).',
  ],
  launcher: { about: { type: 'card', id: 'd2_recaller' } },
});
