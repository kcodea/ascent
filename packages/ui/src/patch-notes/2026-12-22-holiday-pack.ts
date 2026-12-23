import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-22',
  category: 'Systems',
  text: 'New in the shop: the Holiday Pack, a Themed Pack of sixty-three Christmas and winter cosmetics.',
  details: [
    'Twenty heroes and forty Cascades minions get a holiday skin, from Father Frost Brackus to Cookie Thief Beggy and Krampus Malphas.',
    'Two card plates, Gingerbread and Yule Garland, and the Winter Wreath portrait frame.',
    'The Holiday Pack sits on the Themed Packs shelf after the 32 Bit Pack, and its fifth card is always a holiday item.',
    'The items can also drop from chests and other packs: 10 Common, 22 Rare, 24 Epic and 7 Legendary.',
  ],
  launcher: { kind: 'cosmetics', picture: 'packs/holiday-pack.webp' },
});
