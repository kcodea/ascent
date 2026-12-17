# Google Play: Data safety answers (draft)

Play Console > Policy and programs > App content > Data safety. Google asks what is **collected** (sent off the
device) and what is **shared** (passed to another company). Companies that only process data on the developer's
behalf (Supabase, Cloudflare, GitHub) are "service providers" and do not count as sharing.

Source: `apps/site/legal/privacy.md`.

## Overview questions

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | Yes |
| Is all of the user data collected by your app encrypted in transit? | Yes (HTTPS and secure WebSockets only) |
| Which account creation methods does the app support? | "Username and other authentication" (an emailed code; no password) and guest play (Practice and Learn only). If the form offers "My app does not allow users to create an account", do NOT pick it: guest accounts are accounts |
| Do you provide a way for users to request that their data is deleted? | Yes |
| Delete account URL | https://projectascent.app/privacy (section "Deleting your account": in-game steps, and email as the route for someone who cannot open the game) |
| Can users request deletion of some data without deleting the account? | No (optional question; leave unticked) |

## Data types

For every row: **Collected: yes. Shared: no. Processed ephemerally: no.**

| Google's category > type | What it is in ASCENT | Required or optional | Purposes |
|---|---|---|---|
| Personal info > **Email address** | Only if the player signs in | Optional | App functionality, Account management |
| Personal info > **User IDs** | Account id | Required | App functionality, Account management |
| Personal info > **Name** | The player name the player chooses (Google counts nicknames) | Required | App functionality |
| Messages > **Other in-app messages** | Direct messages (kept 1 day) and lobby chat (kept until the game ends) | Optional | App functionality |
| App activity > **App interactions** | Games played, choices, results, rank, progress | Required | App functionality, Analytics |
| App activity > **Other user-generated content** | Warbands, replays, published guides, report notes, bug report text | Required (warbands and replays are part of every game) | App functionality |
| App info and performance > **Crash logs** | Crash and error reports | Required | App functionality (Google lists this under Analytics for crash data: tick Analytics too) |
| App info and performance > **Diagnostics** | Frame rate and loading measurements, device class | Required | Analytics, App functionality |
| Device or other IDs > **Device or other IDs** | A random id the game makes for the device a game was saved from. Not the advertising id | Required | App functionality |

## Not collected

Location (approximate and precise), Address, Phone number, Race and ethnicity, Political or religious beliefs, Sexual
orientation, Other personal info, Financial info (all four types), Health and fitness, Emails, SMS or MMS, Photos,
Videos, Voice or sound recordings, Music files, Other audio files, Files and docs, Calendar, Contacts, In-app search
history, Installed apps, Other actions, Web browsing history, Other app performance data.

## Other App content forms on the same screen

| Form | Answer |
|---|---|
| Privacy policy | https://projectascent.app/privacy |
| Ads | No, the app does not contain ads |
| App access | **Some functionality is restricted.** Guests can play Practice and Learn; every other mode needs an emailed-code sign-in. Give the reviewer's way in here (README.md, "Before submitting") |
| Target audience and content | 13 and over. Do not tick any age band under 13: that brings the Families policy and children's privacy law into play, and the terms set 13 as the minimum |
| News app | No |
| Government app | No |
| Financial features | None |
| Health | None |
| Advertising ID | The app does not use it. If the merged manifest contains `com.google.android.gms.permission.AD_ID` (it should not; the app has no Google Play services), remove it |

## Judgement calls worth a second look

- **"Required" or "optional"** is about whether the player can use the app without it. Email is optional (a guest can play Practice and Learn), but every other mode needs it.
  Messages are optional (you can play without chatting). Everything a normal game produces is required.
- **Sharing: none.** Other players seeing your name, rank and warbands is not "sharing" in Google's sense when it is a
  user-initiated, clearly disclosed part of the app; the policy's "What other players can see" section is that
  disclosure.
- **Deletion keeps anonymised warbands.** Google allows keeping data that is no longer linked to the person, but
  wants it said: the privacy policy says it under "What stays".
