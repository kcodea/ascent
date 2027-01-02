import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-02',
  category: 'Balance',
  text: 'The Shard Weaver\'s Core can no longer be copied, in the Shop or in combat.',
  details: [
    'Spells and hero powers that copy a minion can\'t be aimed at it, and are not used up.',
    'Effects that copy a random or highest minion pick another one. Rise, Rebirth and Reclaim still bring your Core back.',
  ],
});
