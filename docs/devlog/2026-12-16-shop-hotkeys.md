# Shop keys: R refreshes, T upgrades (R-SHOP-KEYS-01)

Owner ask: a bindable hotkey to refresh the Shop, and another to upgrade it.

- Two actions in the key registry (`packages/ui/src/keybinds/keybinds.ts`), so Settings > Keybindings lists them.
- `packages/ui/src/shopHotkeys.ts` clicks the board's own button, and only if the button is the topmost element
  somewhere on its face (nine points, so a small panel over its middle does not stop the key). Every gate (Gold, clock, cooldown, overlays, drag veil, Tutorial, viewer screens) is therefore the button's own;
  a direct `dispatch` would have needed its own copy of each.
- Loading saved bindings: the player's saved keys now win over the defaults of actions they never touched. Before, a new
  action listed earlier in the registry would have silently taken a key the player had put on a later one.
- R and T are my picks (free, next to each other); the owner did not name defaults.
