import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-02',
  category: 'Systems',
  text: 'Replays have a new screen: the rounds on the left, the whole game along the bottom, and nothing in front of the board.',
  details: [
    'Drag to any moment, even the middle of a fight. Pause now stops a fight too.',
    'Point at the bar to see the boards at that moment before you jump there.',
    'Play only the fights or only the Shops, skip long waits, step one action at a time, or jump to the next big moment.',
    'Tab hides the controls and shows the game at full size.',
    'The Runeforge now opens in the right place when you watch a replay or spectate.',
  ],
});
