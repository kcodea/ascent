# 2026-11-30: Happy Birthday, a gift title

Owner: "Create a happy birthday title for shadow lynx and gift it to him".

- **Happy Birthday** (R-PROG-TITLE-GIFT-03): `title_happy_birthday`, gift only, Secret, look `birthday`. Same build as the lemon and
  rook Game Breaker titles: the pill is a birthday cake (owner, after the first look: "Can you make it look like a birthday cake"): frosting, an icing drip, a sponge band and sprinkles. One piece may leave the pill (three candles), so the shared sweep is off and the light runs in the clipped
  `tb-shine` layer, which `TitleBadge` now renders for all three looks. The flames reuse the `tblk-ember` keyframes (transform and
  opacity only, paused off screen, off under reduced motion). The sprinkles are static.

## Granting it

After `progression-inventory` is deployed (the catalog row must exist). The account is ShadowLynx11 #2902:

```sql
insert into public.player_cosmetics (user_id, cosmetic_id, source, source_id)
values ('3385636b-9e6f-43d5-9e6e-8b1e604350ae', 'title_happy_birthday', 'gift', 'owner:2026-11-30')
on conflict (user_id, cosmetic_id) do nothing;
```

A build that does not know the title skips it without marking the gift seen, so the notice appears on the first build that has the look.
