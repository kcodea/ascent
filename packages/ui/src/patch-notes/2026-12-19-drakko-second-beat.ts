import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Systems',
  text: 'Drakko has a new animation: when he makes a Shout go off again, his heart beats twice, a red ring closes on that minion, and its Shout goes off again.',
  details: [
    'Numbers now go up once for each time the Shout goes off, instead of all at once.',
    'It shows in the Shop, at the start and end of your turn and in combat, for you and for your opponent.',
    'A Gilded Drakko beats again for the third Shout.',
  ],
});
