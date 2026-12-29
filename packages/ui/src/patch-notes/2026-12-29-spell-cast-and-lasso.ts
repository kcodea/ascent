import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-29',
  category: 'Systems',
  text: 'New looks for Lasso and for casting a spell.',
  details: [
    'Lasso is thrown from your next open hand slot, and the card it takes dissolves in a flash.',
    'When your spells get stronger, the numbers that pop up are smaller, with a thinner outline.',
    'A Ruby no longer plays a gold ring round the minion on top of its gem.',
    'Casting a spell with no target, like Gold Pouch, plays a smaller effect.',
    'A spell that can\'t be cast, like Mend when you already have 5 Armor, no longer plays the cast effect.',
  ],
});
