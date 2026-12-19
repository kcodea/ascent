import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-10',
  category: 'Systems',
  text: 'Runeforge offers now follow your tribes only.',
  details: [
    'You are "in" a tribe with 2 or more of it on your board at a Basic forge, or 3 or more at an Epic forge.',
    'If a rune for one of your tribes is available, at least one is always offered.',
    'If you are in two tribes, there is a 30% chance a second offered rune is for your other tribe.',
    'Runes no longer count as a match just because your board has a matching keyword like Rally or Shout.',
    'Runes that do not match your tribes can still show up at a discount.',
  ],
});
