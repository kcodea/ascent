import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-11',
  category: 'Balance',
  text: 'Griff no longer triggers itself.',
  details: [
    'Griff now reads: When a different friendly Beast dies in combat, summon this from hand.',
    'A Griff dying does not summon a Griff. Any other friendly Beast dying still does.',
  ],
});
