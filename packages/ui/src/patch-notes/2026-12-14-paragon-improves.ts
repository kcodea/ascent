import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-14',
  category: 'Balance',
  text: 'Paragon now gives +3/+3 and improves itself with every Rally. It used to give a flat +5/+5.',
  details: [
    'New text: "Whenever you trigger a Rally, give a minion of every type +3/+3 permanently. Permanently improve this."',
    'Each Rally raises the next gift by +3/+3: first +3/+3, then +6/+6, then +9/+9.',
    'The improvement lasts the whole game, whether the Rally happens in a fight or in the Shop.',
    'A Gilded Paragon gives double.',
  ],
});
