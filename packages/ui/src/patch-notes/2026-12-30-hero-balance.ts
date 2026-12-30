import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-30',
  category: 'Balance',
  launcher: { about: { type: 'hero', id: 'pete' } },
  text: 'Hero balance: Hunch, Merrin, Ayse, Brackus, Underdweller, Gorr, Membrance and Pete.',
  details: [
    'Hunch: Armor 25 to 15. His hero power starts at 2 Gold (was 3).',
    'Merrin: every 10 friendly deaths, gain a charge of the hero power. The count carries from combat to combat.',
    'Ayse: Armor 25 to 18. Lucky Seat needs 2 Enchanted cards (was 3).',
    'Ayse with the Ancient of Bonds: completing Lucky Seat gives your left-most and right-most minions +5/+6.',
    'Brackus: the Tier 7 minion unlocks after you spend 65 Gold (was 70).',
    'Underdweller: Armor 19 to 23. With the Ancient of Bonds, both copies gain +8/+8, improving by +8/+8 (was +2/+2).',
    'Gorr: Armor 23 to 25. With the Ancient of Bonds, the cards gain +5/+5, improving by +5/+5 (was +2/+2).',
    'Membrance: Armor 18 to 20. With the Ancient of War, the exact copies cost 4 Gold (was 6).',
    'Pete: every 2 Refreshes (was 3), your 2 right-most Shop minions (was 1) are from the tier above.',
    'Pete with the Ancient of War: Stealth is off the list of random keywords for now.',
    'Pete with the Ancient of Genesis: get an Indy, and your Indys need only 4 Refreshes.',
    'Pete with the Ancient of Time: at End of Turn, each minion in a frozen Shop goes up 1 tier. The Shop stays frozen.',
  ],
});
