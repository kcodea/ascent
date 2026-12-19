import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-16',
  category: 'Balance',
  text: 'Effects that pick a minion of each type now always pick at random.',
  details: [
    'Great Pot, Fatecarver, Furlboggen, Five Banners, Shared Table and United Front used to pick your left-most minion of each type.',
    'Standard Bearer and Paragon were already random.',
    'All-types minions still always get their own buff.',
  ],
});
