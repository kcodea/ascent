# 2026-12-03 — Direct messages in a game: the speech bubble, Do not disturb, per-friend mute

Fifth stacked `feat/live-room` PR. Owner: "Make our DM's and private messaging better on this pr too. The lobby chat is
so good ... use our in game text bubbles for direct messages when players receive them."

- **Finding**: DMs and lobby chat already share one component family (`packages/ui/src/chat/`: ChatRow, ChatBody,
  ChatComposer, quote jump) with replies, emotes, report, block, filter, read-when-seen. The gap was in-game delivery.
- **In a game** the DmToast renders as a speech bubble in the lobby chat bubbles' look (`.dm-gbub`, dm.css), top of the
  screen, one at a time with "+N new", `tabIndex=-1` so it never takes focus. Rules in `dmInGame.ts` (`dmPopKind`).
- **Settings** (both panels): Show direct messages in game (on), Do not disturb (off). **Mute** per friend in the chat
  header (this device).
- No server change. Proposed next (not built): DM typing indicator (needs a hub relay), out-of-game OS notifications,
  phone chat as a full sheet, Report then Block in one step, a link refusal in DMs (needs the hub's DM send).
