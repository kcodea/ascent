# The web build gets 6 GB

`vite build` runs in one Node process, and Node's default limit on the CI runner is about 2 GB. The game reached it on 2026-12-29: `checks` stopped
with "JavaScript heap out of memory" (exit 134) while rendering chunks on #3400, a pull request that adds almost nothing to the bundle.

The limit is set in `apps/web`'s own `build` script, not in `ci.yml`, so the desktop, Mac and phone builds that run `npm run build:web` have it too.
The two type checks already had the same limit in `ci.yml`.
