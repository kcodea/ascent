import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Balance',
  text: 'Hot Hands now counts every time a Ruby casts from your hand, not just each Ruby card.',
  details: [
    'A Ruby that casts 3 times moves Hot Hands up by 3. Extra casts carry over to the next count.',
    'Each 4th cast lands once on all your Kobolds, or twice if Hot Hands is Gilded.',
    'Danny: a Ruby from your hand gets 1 additional cast on him in total. With Resonance it casts 3 times (was 4).',
  ],
});
