import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-29',
  category: 'Balance',
  launcher: { about: { type: 'hero', id: 'harlan' } },
  text: 'Six heroes are back: Fibbsy, Tiff, Runesmith, Guardian, Harlan and Odelle. Each one now has six Ancients.',
  details: [
    'Their hero powers are the ones you remember.',
    'Fibbsy is offered only where Kobolds are active, and Tiff only where Dragons are.',
    'Runesmith and Guardian Ancients grow with every rune you own.',
    'Harlan Ancients make Buyout cheaper or turn the cards you take into stats.',
    'Buyout now deals the new Shop in as a Refresh does.',
    'Fibbsy, Tiff, Harlan and Odelle each have achievements and titles to earn.',
  ],
});
