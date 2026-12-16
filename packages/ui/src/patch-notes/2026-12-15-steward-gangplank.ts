import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Systems',
  text: 'Fixed: a spell copied by Steward of Spells now triggers Gangplank before the fight.',
  details: [
    'The buff used to land after the fight had started, so it missed that fight.',
  ],
});
