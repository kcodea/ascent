import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-28',
  category: 'Balance',
  text: 'Rune of Might now works with every spell.',
  details: [
    'Rubies now trigger it, not only Shop spells.',
    'The Might of Aeon it casts now counts as a spell you cast, so Cavern Fiend and others count it.',
  ],
});
