import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-22',
  category: 'Systems',
  text: 'Effects that damage your own minions have a new animation: the source flares red and a red blade cuts across each minion it hits.',
  details: [
    'Each minion\'s Health drops as its cut lands.',
    'It shows in the Shop and in combat, for you and for your opponent.',
    'Hawg and Eatah use it now. Minions with their own animation for this, like Fel Spikes and Gasket, keep it.',
  ],
});
