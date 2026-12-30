import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-30',
  category: 'Systems',
  text: 'The Runeforge is sharper, and Inspect the board is almost three times faster.',
  details: [
    'Runes and their text are now drawn at full resolution.',
    'The scenery and your hand blur a little behind the runes. The board stays sharp.',
    'Re-roll and Inspect the board no longer cover the Gold and the clock.',
    'Fixed the light cutting across a rune\'s price, the Tier up price and the Freeze gem.',
  ],
});
