import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Balance',
  text: 'Hot Hands now counts every time a Ruby casts from your hand, not just each Ruby card.',
  details: [
    'A Ruby that casts twice moves Hot Hands up by 2. Extra casts carry over to the next count.',
    'Each 4th cast lands once on all your Kobolds, or twice if Hot Hands is Gilded.',
    'With Resonance, a Ruby cast on Danny casts 4 times, so it fills the whole count.',
  ],
});
