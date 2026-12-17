# Store listings: drafts and checklist

Drafts for the App Store (Apple) and Google Play listings of ASCENT. Written 2026-12-15 from the live privacy policy
(`apps/site/legal/privacy.md`) and what the game's code collects. **Nothing here has been submitted.** Both stores
change their forms often, and these drafts were written from memory of the forms, not from the live consoles: when a
question on screen does not match, answer the question on screen and fix the draft.

| File | What it is for |
|---|---|
| [listing-copy.md](listing-copy.md) | Name, subtitle, descriptions, keywords, category, links, notes for the reviewer |
| [apple-privacy-labels.md](apple-privacy-labels.md) | App Store Connect > App Privacy ("nutrition labels") |
| [google-data-safety.md](google-data-safety.md) | Play Console > App content > Data safety |
| [age-ratings.md](age-ratings.md) | Apple's age rating questions and Google's IARC questionnaire |

## Facts every form asks for

| | |
|---|---|
| App name | ASCENT (see listing-copy.md for the fallback if the name is taken) |
| Bundle id / package | `com.kcodea.ascent` |
| Seller | Michael Neaton (individual) |
| Support email | support@projectascent.app |
| Website | https://projectascent.app |
| Privacy policy | https://projectascent.app/privacy |
| Terms | https://projectascent.app/terms |
| Account deletion (Google asks for a web link) | https://projectascent.app/privacy (section "Deleting your account") |
| Price | Free. No in-app purchases, no ads |
| Orientation | Landscape only |
| Minimum OS | Android 8.0 (API 26). iOS: whatever Capacitor 9 requires; confirm in Xcode's build log |
| Sign-in | Needed for every mode except Practice and Learn, which a guest can play. Sign-in is an emailed code, so the reviewer needs a way in: see "Before submitting" |
| Encryption (Apple export compliance) | Only standard HTTPS. Answer "uses encryption: yes, exempt" (`ITSAppUsesNonExemptEncryption = NO`) |

## What only Mike can supply

1. **Screenshots.** Apple needs iPhone 6.9" (1320 x 2868 or landscape 2868 x 1320) and, if iPad is supported, 13" iPad.
   **Apple iPhone set done 2026-12-17:** seven portrait pictures in `iphone-portrait/`, numbered in upload order (headlines in
   `listing-copy.md`). Google still needs at least 2 phone screenshots, plus a 1024 x 500 feature graphic.
2. **App icon.** 1024 x 1024 PNG, no transparency, no rounded corners (Apple rounds it). Google wants 512 x 512 and
   an adaptive icon (foreground + background layers). **Done 2026-12-15:** both apps use
   the painterly gold A Mike picked (source pictures in `apps/mobile/art`; `node scripts/mobile-icons.mjs` redraws every size); the store copies are `icon-apple-1024.png` and
   `icon-google-512.png` in this folder.
3. **iPad: yes or no.** The draft assumes iPhone only at launch. Supporting iPad means iPad screenshots and testing
   the layout on a tablet.
4. **Countries.** Draft assumes all countries except mainland China, where games need a government licence (to be
   confirmed before launch). Note: some countries have loot-box rules; the game's packs are bought
   only with currency earned in play, which is the usual exemption.
5. **Google's 12 testers** for the 14-day closed test (personal accounts must run one before going public).
6. **The declarations**: content rights (you own or licensed everything, including AI-assisted art: see the site's
   AI page), and Apple's Digital Services Act trader status for the EU (an individual offering a free app with no
   purchases can usually declare "not a trader"; that is a legal statement, so read Apple's wording yourself).

## Before submitting

- **Reviewer access.** Ranked, Versus, Duos and the Gauntlet need an account, and the reviewer cannot read our email to get
  a sign-in code. Decide how they get in (a review-only account, or a demo video if the store accepts one) and fill in the
  sign-in details in App Store Connect and in Play Console's App access. **Not built yet (2026-12-17).**
- The privacy policy must be live with the two small corrections in this PR (phone apps download the game from
  GitHub; blocking works from a player's card, not only the friends list).
- A release that carries the phone pack must exist (kcodea/ascent#3172, then a Ship Ascent).
- Report, block, mute and the "I agree" notice must be in that release: Apple checks for them on apps with chat.
