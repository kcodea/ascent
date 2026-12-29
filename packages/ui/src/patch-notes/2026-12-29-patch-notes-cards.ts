import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-29',
  category: 'Systems',
  text: 'Patch Notes now show the old card and the new card side by side.',
  details: [
    'Point at a changed minion, spell or rune to see both cards. On a phone, tap it.',
    'Changed numbers are green for a buff and red for a nerf. Changed words are bold.',
    'The Game tab can show only Units, Spells, Runes, Heroes or Ancients.',
  ],
});
