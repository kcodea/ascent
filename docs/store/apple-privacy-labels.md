# Apple: App Privacy answers (draft)

App Store Connect > your app > App Privacy. Apple asks, for each kind of data, whether it is collected, what it is
used for, whether it is linked to the user's identity, and whether it is used to track them. "Collected" means it
leaves the device and is kept longer than it takes to answer the request.

Source: `apps/site/legal/privacy.md`. If the policy changes, change this.

## First question

**Do you or your third-party partners collect data from this app?** Yes.

## Tracking

**Is any data used to track the user?** No, for every type. The game has no ads, no advertising identifiers, no
analytics or advertising kits, and shares data with no data broker. So the app needs no App Tracking Transparency
prompt.

## Data types to tick

Everything below is **Linked to the user** (it is stored against the account id, guest accounts included) and
**Not used for tracking**.

| Apple's data type | What it is in ASCENT | Purposes to tick |
|---|---|---|
| Contact Info > **Email Address** | Only if the player signs in | App Functionality |
| Identifiers > **User ID** | The account id; player name and tag | App Functionality |
| Identifiers > **Device ID** | A random id for the device a game was saved from. It is made by the game, not the phone's advertising or vendor id. Tick it to be safe; Apple's definition covers "device-level ID" | App Functionality |
| User Content > **Gameplay Content** | Warbands, choices, results, rank, replays, progress, saved game | App Functionality, Analytics |
| User Content > **Other User Content** | Direct messages, lobby chat, published guides, the note typed in a player report | App Functionality |
| User Content > **Customer Support** | Bug reports the player chooses to send | App Functionality |
| Usage Data > **Product Interaction** | Which heroes, cards and modes are played, used in aggregate to balance the game | Analytics, App Functionality |
| Diagnostics > **Crash Data** | Crash and error reports | App Functionality |
| Diagnostics > **Performance Data** | Frame rate and loading measurements from phones | App Functionality, Analytics |
| Diagnostics > **Other Diagnostic Data** | Game version, OS, screen size, memory attached to those reports | App Functionality |

"Analytics" here is Apple's term for understanding how the app is used. It does not mean a third-party analytics
service; there is none.

## Data types to leave unticked

Name (the game never asks for a real name; the player name is covered under User ID), Phone Number, Physical
Address, Other Contact Info, Health, Fitness, Financial Info (all), Location (precise and coarse), Sensitive Info,
Contacts, Photos or Videos, Audio Data, Emails or Text Messages (this means reading the phone's own mail and SMS; the
game's own chat is "Other User Content"), Browsing History, Search History, Purchases (nothing is sold), Advertising
Data, Other Usage Data, Surroundings, Body, Other Data Types.

## Judgement calls worth a second look

- **Direct messages** are deleted from the servers after 1 day and lobby chat when the game ends. Apple's "collected"
  excludes data kept only to service a request in real time; messages are stored for a day, so they are declared.
- **Player name as "Name"?** Apple's "Name" is a first or last name. A chosen handle is an identifier. If the reviewer
  disagrees, adding "Name" with App Functionality is harmless.
- **Diagnostics are linked.** The account id is attached to crash reports when signed in, so they are "linked", not
  anonymous. That matches the policy.
- **When cosmetics go on sale:** add Purchases > Purchase History, and the terms and policy need the matching edits.

## The privacy manifest (code, not a form)

Apple also requires a `PrivacyInfo.xcprivacy` file in the app listing "required reason" APIs the app or its libraries
use (file timestamps, disk space, UserDefaults and similar). Capacitor and the update library ship their own; the app
target may need one that repeats the data types above. This is checked at upload, so the first TestFlight upload will
say exactly what is missing. Not written yet.
