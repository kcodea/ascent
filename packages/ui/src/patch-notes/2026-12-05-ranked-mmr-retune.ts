import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Balance',
  text: 'Ranked: 2nd and 3rd place now earn less MMR than before, so 1st place matters more. Ascendant\'s middle places cost more.',
  details: [
    '2nd place now earns half of what 1st does, and 3rd a quarter (was about 70% and 40%).',
    'Bronze: +100, +50, +25, +15, -9, -24, -42, -60.',
    'Silver: +90, +45, +23, +14, -11, -28, -49, -70.',
    'Gold: +80, +40, +20, +12, -12, -32, -56, -80.',
    'Platinum: +70, +35, +18, +11, -14, -36, -63, -90.',
    'Diamond: +60, +30, +15, +9, -15, -40, -70, -100.',
    'Ascendant: +50, +25, +13, +3, -24, -56, -90, -110.',
    'Ranked Duos follows: Bronze +75, +20, -17, -51 up to Ascendant +38, +8, -40, -100.',
  ],
});
