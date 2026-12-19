# 2026-12-05: EXODIA, a gift title

Owner: "create an EXODIA title and gift it to rooks, make it really cool and unique".

- **EXODIA** (R-PROG-TITLE-GIFT-04): `title_exodia`, gift only, Secret, look `exodia`. The forbidden one, sealed in five pieces:
  an obsidian pill in a gold rim, the name in molten gold with wide tracking, a carved tick band along the top and bottom
  edges, and a gold seal medallion (a pentagon of five sockets around a core) on the right end that leaves the box.
- Motion, on a 6 s loop: the five seals ignite one by one (0.42 s apart), the core flares as the last lands, a ring bursts
  out of the medallion and a wave of gold crosses the name; then the seals go dark in the same order. Each seal is its own
  `<i>` in `.tb-seal` (`EXODIA_SEALS` in TitleBadge), so all of it is transform and opacity on static gradients. The
  medallion has no `filter` (its children animate, and a filtered parent would repaint every frame). Paused off screen
  (`tb-live`), and still with the seals lit under reduced motion.

## Granting it

After `progression-inventory` is deployed and invoked once (the catalog row must exist). The account is Rooks #9083:

```sql
insert into public.player_cosmetics (user_id, cosmetic_id, source, source_id)
values ('81c2e149-c3ed-49cf-8d4e-764ad9713698', 'title_exodia', 'gift', 'owner:2026-12-05')
on conflict (user_id, cosmetic_id) do nothing;
```

A build that does not know the title skips it without marking the gift seen, so the notice appears on the first build that has the look.
