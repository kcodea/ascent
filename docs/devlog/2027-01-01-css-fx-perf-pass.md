# CSS and effects performance pass (no visible change)

Part of the code review Michael asked for ("i want to make sure we know what may be causing issues to performance").

- Lit Tier pips, triple arrows, Versus Ready gem: the loop runs on a plain element, filter and mask on a still child. Headless Chromium
  screenshots before and after, animations frozen at four moments: identical.
- Five CSS rules put a class that flips on `.app` in front of a bare `*`. Flipping `.combat` / `.staged` restyled 161 elements of a
  160-element test page with the real stylesheets, and 5 / 6 now. What takes the pointer compared equal on 2,268 element and state pairs.
- The board looks' stage pool is 16 on desktop (3 on phones), and a look that never draws behind the cards (47 of 96) no longer mounts there.
- Not done: skipping equal `--psh-*` writes in StatusBar. Chromium already ignores them (0 elements restyled). The Choose One (Both) glow
  still loops on its filtered element: its arrival scales the same element and its two forms take their box from the hover glow's rules.

Not measured: frame times on a real GPU. Rules and lessons: `docs/performance.md` §3u.
