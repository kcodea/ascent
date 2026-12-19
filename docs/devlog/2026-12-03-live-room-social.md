# 2026-12-03 — Spectator chat: player opt-in, no links, Report

Fourth stacked `feat/live-room` PR. Owner: "talk with the community, talk with players if they opt in", with
moderation from day one.

- **Finding**: per-game spectator chat already existed (lobby chat, R-LOBBY-CHAT-01, over the game's own Durable Object
  socket: rate limit 1/s burst 5, `cleanDmBody` caps, guest refusal, mute, swear filter, replies, catch-up). So this PR
  extends it rather than adding a parallel chat.
- **Opt-in** (R-LOBBY-CHAT-OPTIN-01): a `ChatGate` on the session (`hide-chat` for a live lobby publisher, whose chat is
  only them and their stands; `hide-spectators` for a seated Versus player). Off by default. Gate is client-side on the
  player's own client (messages, backlog, typing, bubbles). The listing's status gains optional `chat` so watchers see
  whether the player reads. NOTE: this changes the default for players (before, they saw the stands).
- **No links** (R-LOBBY-CHAT-LINKS-01): one pattern in `@game/versus-cf/lobbyChat` (`LOBBY_CHAT_LINK`), refused by the
  client before sending and by `LobbyChat.post` (`link`). Worker redeploy needed for the server half.
- **Report** (R-LOBBY-CHAT-REPORT-01): `lobby_chat_report` RPC + `moderation.lobby_chat_reports`
  (`supabase/migrations/2026-12-03-lobby-chat-reports.sql`, NOT applied). Reporter's copy, `verified = false`;
  follow-up: have the object forward its own copy through a key-gated writer, and list these in the dashboard.
- Block from lobby chat: not added (the friends block is for friends); proposed.

Deploy / apply order: 1) apply the SQL migration; 2) redeploy the versus Worker (link refusal). The client degrades
cleanly before both (Report reads "Not sent. Retry"; links are refused client-side).
