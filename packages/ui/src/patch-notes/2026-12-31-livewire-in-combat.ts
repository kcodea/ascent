import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Balance',
  text: 'Livewire now works in combat: a Shop spell cast during a fight, like the one from Picky Dragon, sets it off.',
  details: [
    'Rubies it casts in combat last for that fight, like other combat Rubies.',
    'Before, only Shop spells cast in the Shop phase counted.',
  ],
});
