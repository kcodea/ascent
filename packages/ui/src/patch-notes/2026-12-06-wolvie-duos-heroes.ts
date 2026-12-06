import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-06',
  category: 'Balance',
  text: 'Wolvie can no longer give another Wolvie Rise, and Duos no longer offers heroes without Ancients.',
  details: [
    'Wolvie now reads "Taunt. Echo: give a friendly non-Wolvie Beast Rise." Two Wolvies can no longer pass Rise back and forth.',
    'Versus and Ranked Duos now offer the same heroes as Ranked. Runesmith and Guardian have no Ancients yet, so they are not offered there either.',
  ],
});
