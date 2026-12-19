import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Systems',
  text: 'A card locked in your hand no longer counts toward a triple.',
  details: [
    'It joins a triple the moment its lock ends, like when you reach the Tier it waits for.',
  ],
  launcher: { kind: 'gameplay' },
});
