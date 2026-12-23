import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-22',
  category: 'Systems',
  text: 'Your Ancient meter is now a bronze plate built into the table, next to your hero power. It fills with gold as you Refresh and fight.',
  details: [
    'It replaces the ring around the hero power and the Ancients label.',
    'Your hero power tooltip shows the same bar until you pick an Ancient.',
    'Once you pick an Ancient, the plate takes its color and shows its name.',
    'Point at the plate, or tap it, to see your exact count and all six Ancients.',
  ],
});
