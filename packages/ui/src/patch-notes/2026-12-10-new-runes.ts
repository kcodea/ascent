import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-10',
  category: 'Balance',
  text: 'Eight runes join The Outskirts, and two Epic runes become Basic.',
  details: [
    'Earthquaking (Basic, 3 Gold): Get an Earthbreaker. Your Earthbreakers trigger twice.',
    'Walk the Plank (Basic, 3 Gold): Get a Gangplank. Your Gangplanks buff 3 friendly Dwarves.',
    'Orchestra (Basic, 2 Gold): Get a Conductor. Repeat every turn.',
    'Good Boy (Basic, 4 Gold): Get a Kennelmaster. Your Kennelmasters also give Health.',
    'Mama Drake (Epic, 3 Gold): When you cast a Shop spell, give your minions +4 Health.',
    'Sharpened Mugs (Epic, 3 Gold): When a Dwarf gains Attack, give it +3 Health.',
    'Symphony (Epic, 4 Gold): Get a Conductor. Your Conductors trigger twice.',
    "Griff's Nest (Epic) is now offered here too.",
    'Delayed Duplication is now a Basic rune. Ascension is now a Basic rune that costs 3 Gold.',
  ],
});
