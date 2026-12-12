import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-11',
  category: 'Balance',
  text: 'Orivax and Recaller changed.',
  details: [
    'Orivax: your Shouts now trigger 1 additional time. It was 2.',
    'Recaller is now an Equip minion. Equip Recollection (1): get a copy of the last Shop spell you cast this turn.',
    'You can use Recollection once each turn while Recaller is on your board.',
  ],
});
