import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-28',
  category: 'Systems',
  text: 'Rise, Flurry, Execute and Rebirth now have a backup look if their animation cannot play on your device.',
  details: ['If the animation does not draw, the minion shows a still version of the same effect. The animation comes back if it starts working again.'],
});
