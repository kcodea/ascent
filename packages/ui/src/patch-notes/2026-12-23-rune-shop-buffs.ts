import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-23',
  category: 'Systems',
  text: 'Runes that buff minions in the Shop, like Merchant’s Chorus, now send the purple mist from the rune to each minion.',
  details: ['The mist from a Shout now waits for the minion you played to land.'],
});
