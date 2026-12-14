# Terms and privacy notice (R-LEGAL-NOTICE-01)

2026-12-14. Owner: "Yes, build it". Both app stores want the terms and privacy policy linked inside the game, and
Apple expects a player to agree to terms before using chat.

## What was built

- `packages/ui/src/legal/legal.ts`: the two addresses, the published version, and the device's answer
  (localStorage `ascent.legal.accepted`).
- `TermsNotice` (mounted once in Game.tsx): a window on the main menu with both links and one button, I agree. No
  close, no Escape. Never over a game, a replay or a Versus match.
- Settings > Account: Terms of Service and Privacy Policy rows, for guests too.

## It ships switched off

`LEGAL.version` is `null`. The documents are drafts and `projectascent.app/terms` and `/privacy` do not exist. While
it is null nothing renders. **To switch it on:** publish both pages, then set `LEGAL.version` to that date and add a
patch note. Changing the date later asks every player again.

## Not done

- The answer lives on the device, not the account.
- A new player dropped straight into the tutorial is asked when they first reach the main menu.
- The website has no /terms or /privacy page yet.
