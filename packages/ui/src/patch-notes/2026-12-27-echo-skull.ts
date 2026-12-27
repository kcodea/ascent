import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-27',
  category: 'Systems',
  text: 'Echo has a new animation: the skull pulls the dying card into itself, then bursts into a ring of smoke.',
  details: [
    'If the minion stays alive, its card stays where it is and the smoke rolls out behind it.',
    'It plays in the Shop, at End of Turn and in combat. Its sounds and timing have not changed.',
  ],
});
