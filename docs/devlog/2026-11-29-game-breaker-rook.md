# 2026-11-29: Game Breaker, the rook

Owner: "Create a new game breaker title with a rook chest piece flair, and grant it to Rooks".

- **A second Game Breaker** (R-PROG-TITLE-GIFT-02): `title_game_breaker_rook`, same name, gift only, Secret, look `rook`. It is its own
  item, so the lemon one (R-PROG-TITLE-GIFT-01) is untouched.
- **The look** reuses the lemon's build: the pill may let one thing out of its box (the rook, where the lemon has its leaf), so the shared
  sweep is off and the light runs in the clipped `tb-shine` layer, which `TitleBadge` now renders for both looks. Ebony pill, ivory frame
  and name, a faint board at the far end. The rook is static; the only loop is the light (transform only, paused off screen).
- I read "chest piece" as "chess piece".

## Granting it

After `progression-inventory` is deployed (the catalog row must exist) AND the release that carries the look is out. The account is
Rooks #9083:

```sql
insert into public.player_cosmetics (user_id, cosmetic_id, source, source_id)
values ('81c2e149-c3ed-49cf-8d4e-764ad9713698', 'title_game_breaker_rook', 'gift', 'owner:2026-11-29')
on conflict (user_id, cosmetic_id) do nothing;
```

On a build without the look the title id is unknown, so the badge and the gift notice show nothing for it.
