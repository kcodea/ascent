import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-25',
  category: 'Balance',
  text: 'Gilding a Quest minion now keeps the progress of your best unfinished copy. Before, one finished copy made the Gilded one finished too.',
  details: ['One finished copy and one that is 1 away make a Gilded copy that is 1 away.'],
});
