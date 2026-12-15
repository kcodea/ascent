import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Systems',
  text: 'Fixed: a spell that gives you a card now works when the spell is the last card of a full hand.',
  details: [
    'A spell leaves your hand before its effect happens, so the card it gives has room.',
    'This was losing cards from spells like Mirror Image and Reinforcing Ale.',
  ],
});
