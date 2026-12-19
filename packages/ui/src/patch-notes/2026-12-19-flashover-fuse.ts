import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Systems',
  text: 'Flashover has a new effect. When a Dragon gains Health, Flashover flicks a spark at its Health. A fuse burns along the bottom of the card, red turning to gold, and lights up the Attack.',
  details: [
    'The Attack goes up when the fuse reaches it.',
    'A Gilded Flashover or two Flashovers burn one fuse with the full amount.',
    'It shows in the Shop, at Start and End of Turn and in combat, for you and for your opponent.',
  ],
});
