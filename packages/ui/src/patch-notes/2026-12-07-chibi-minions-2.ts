import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-07',
  category: 'Systems',
  text: 'The Chibi Pack grows: twenty more Set 2 minions get a chibi skin.',
  details: [
    'New chibi skins include Hydraskus, Karwind, Orivax, Geode Guardian, T-Rex and Cinderchef, making sixty Chibi skins in all.',
    'They come from the Chibi Pack and can also drop from chests and other packs: 8 Common, 6 Rare, 4 Epic and 2 Legendary.',
  ],
  launcher: { kind: 'cosmetics', picture: 'packs/chibi-pack.webp' },
});
