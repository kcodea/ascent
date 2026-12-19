# 2026-12-10: Trackpad Master, a gift title

Owner: "create a title for aimster -> Trackpad Master", then "and gift it to her".

- **Trackpad Master** (R-PROG-TITLE-GIFT-05): `title_trackpad_master`, gift only, Secret, look `trackpad`. A laptop's palm
  rest: a brushed aluminium pill, the name in space grey, and a dark glass trackpad on the right end that leaves the box.
- Motion, on a 4.8 s loop: a cursor glides across the pad, stops, presses, and a tap ripple opens at its tip. The cursor
  is its own `<i>` in `.tb-seal` (`TRACKPAD_CURSOR` in TitleBadge), so all of it is transform and opacity. The pad has no
  `filter`. Paused off screen (`tb-live`), and still under reduced motion.
- The look was not approved by the owner before the PR. It follows the lemon / rook / birthday / exodia build.

## Granting it

After merge, `progression-inventory` must be deployed and invoked once (the catalog row must exist). The account is
Aimster #4217, the only profile whose name matches:

```sql
insert into public.player_cosmetics (user_id, cosmetic_id, source, source_id)
values ('23e33e16-13f1-46ef-89a0-752c4fb1eb68', 'title_trackpad_master', 'gift', 'owner:2026-12-10')
on conflict (user_id, cosmetic_id) do nothing;
```

A build that does not know the title skips it without marking the gift seen, so the notice appears on the first build that has the look.
