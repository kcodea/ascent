import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-11',
  category: 'Balance',
  text: 'Xerox with the Ancient of Time now gets a plain copy at Start of Turn. It used to be an exact copy.',
  details: ['The copy has the card\'s printed stats. It does not keep buffs and it is never Gilded.'],
  launcher: { about: { type: 'hero', id: 'xerox' } },
});
