import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-16',
  category: 'Systems',
  text: 'New keys for the Shop: press R to refresh it and T to upgrade it.',
  details: [
    'Change either key in Settings, under Keybindings.',
    'A key does exactly what pressing the button does, and nothing when the button cannot be pressed.',
    'If you already use R or T for something else, that stays, and the new action starts with no key.',
  ],
});
