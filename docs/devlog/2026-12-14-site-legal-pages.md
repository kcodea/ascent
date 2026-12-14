# Terms and privacy pages on the website (R-LEGAL-PAGES-01)

2026-12-14. Owner: "build the terms and privacy pages on the website". The game's terms notice (R-LEGAL-NOTICE-01)
links to `projectascent.app/terms` and `/privacy`; both stores want the same two links on the listing.

## How it works

- The text is `apps/site/legal/terms.md` and `privacy.md`. **These are now the source**; the earlier drafts under
  `docs/legal/` were never tracked. Edit the text there.
- `apps/site/scripts/legal.mjs` reads a small fixed Markdown (headings, paragraphs, lists, tables, links, emphasis)
  and escapes everything first. No Markdown dependency was added.
- `vite.config.ts` fills the two page shells (`terms/index.html`, `privacy/index.html`) in dev and in the build, and
  lists them as build entries, so the build has `dist/terms/index.html` and `dist/privacy/index.html`.

## Drafts

A `[square-bracket]` item is a blank. While a document has one, its page shows a draft banner, highlights the blank
and is `noindex`. `legal.test.ts` also fails if the game's `LEGAL.version` is set while a blank remains.

## To go live

1. Fill every blank in both files (the page loses its banner by itself).
2. Production deploy of the site, on Mike's explicit go.
3. Set `LEGAL.version` in `packages/ui/src/legal/legal.ts` to that date and add a patch note.

## Not done

- The landing page has no link to either page (kcodea/ascent#3155 had `index.html` open).
- Not deployed anywhere, not even a preview.
