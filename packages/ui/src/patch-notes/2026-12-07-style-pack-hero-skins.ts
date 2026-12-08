import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-07',
  category: 'Systems',
  text: 'A hundred new hero skins across five Themed Packs.',
  details: [
    'Crayon, Low Poly, 8 Bit, Sketchbook and Stained Glass each get twenty hero skins, so those packs can now give a hero skin as well as minion skins.',
    'Each pack has 3 Common, 6 Rare, 8 Epic and 3 Legendary hero skins, and they can also drop from chests and other packs.',
  ],
  launcher: { kind: 'cosmetics', picture: 'packs/stainedglass-pack.webp' },
});
