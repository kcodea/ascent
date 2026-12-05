import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Systems',
  text: 'Fixed the Pack Shop hiding the style packs: the Themed Packs tab now shows all of them, and the category packs have their own Category Packs tab.',
  details: [
    'Themed Packs: Scribble, Plushie, 8 Bit, Voxel, Low Poly, Sketchbook, Encore, Crayon, Sports, Stained Glass and Sci-Fi.',
    'Category Packs: Emote, Minion, Attack Animation, Card Plate, Hero, Portrait Frame and Title.',
    'Before, the style packs were on sale but could only be seen when one came up as a Featured deal.',
  ],
});
