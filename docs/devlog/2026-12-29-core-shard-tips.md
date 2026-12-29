# The Core: no window, a tip on each Shard, counters

Owner: "i want to nix the mouse over window. The shards below it give us good enough ... Allow the player to mouseover that to see the
specific buff the shards are giving as well. Make sure the core also gets a tally or whatever it needs for specific awakenings."

- `CoreSheet` and `coreSheet` are gone. The Core's hover and inspect card has nothing beside it, and its text prints End of Turn, then the Awakening.
- Each socket (`CoreShards.tsx`) opens the shared tip with what all the Shards of that kind give now. An empty one says how many are left. The card's
  own hover reveal steps aside. A finger taps a socket.
- `awakeningCount` feeds `stepProgress`: Frothing wears the Gold plate (10), Hungry the diamonds (3), Spellbound the diamonds (2). The sockets move below it.
- The Core prints granted Rise, Critical Strike and Engraved like any other minion again.
