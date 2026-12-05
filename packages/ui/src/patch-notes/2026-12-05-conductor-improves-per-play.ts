import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Balance',
  text: 'Conductor now improves for every Conductor you play, not every time its Shout triggers.',
  details: [
    'Conductor: Shout: give adjacent minions +2/+2. Improves for every Conductor played this game.',
    'Gilded Conductor gives double: +4/+4, then +4/+4 more for every Conductor played.',
    'Copying or repeating its Shout still gives the current amount, but no longer improves it.',
  ],
});
