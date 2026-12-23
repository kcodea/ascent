import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-18',
  category: 'Systems',
  text: 'Phone app: turn on Auto during a fight and you go back to the Shop by yourself when it ends.',
  details: [
    'The Auto switch is under the diamond on the fight screen. It stays the way you leave it.',
    'It waits while you have the round summary, a card or the menu open.',
    'Late rounds should run smoother: Rise, Flurry, Execute and Ward stand still on a phone, and fewer effects play at once.',
    'The screen no longer jumps around while you type.',
    'The Runeforge is larger, and achievement pop-ups sit clear of the camera.',
  ],
});
