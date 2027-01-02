import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-01',
  category: 'Systems',
  text: 'A minion you take from the Shop now always matches the one the Shop showed you, buffs and all.',
  details: [
    'This covers Harlan\'s Buyout, Lasso and everything else that takes a Shop minion for free. They used to drop some or all of its buffs.',
    'One purchase no longer uses up two free buys.',
    'With Rune of the Wishbone, Underdweller\'s second Discover now also offers minions that died last combat.',
    'Quillen with the Ancient of War now gets the Season 1 Paragon.',
  ],
  launcher: { kind: 'gameplay' },
});
