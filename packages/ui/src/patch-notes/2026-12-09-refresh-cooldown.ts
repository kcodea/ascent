import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-09',
  category: 'Systems',
  text: 'The shop Refresh button now rolls at most once every 0.6 seconds, so mashing it can no longer burn through your Gold.',
  details: [
    'A press that comes too soon does nothing and costs nothing. Wait a beat and press again.',
    'The button loses its glow for that moment, so you can see when it is ready again.',
  ],
});
