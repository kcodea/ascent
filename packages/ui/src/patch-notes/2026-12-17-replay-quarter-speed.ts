import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-17',
  category: 'Systems',
  text: 'Replays can now play at 0.25x speed.',
  details: [
    'The replay speed now changes fights too, not only the Shop.',
    'Below 1x, card effects slow down with the fight.',
  ],
});
