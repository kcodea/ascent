import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-07',
  category: 'Systems',
  text: 'Twenty-four new emotes, from Laughing Heckler to Party Crasher, now drop from the Emote Pack and chests.',
  details: [
    'New bubbles for your emote menu, including Sleepy Armadiyo, Facepalm Gary, Evil Plan Frank, Dunked On and Cheers.',
    'They come from the Emote Pack on the shop shelf, and from any chest or pack: 10 Rare, 9 Epic and 5 Legendary.',
  ],
  launcher: { kind: 'cosmetics', picture: 'packs/emote-pack.webp' },
});
