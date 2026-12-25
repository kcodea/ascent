# Phone memory: room to spare (2026-12-25)

Mike's iPhone kept closing the game page, most often as the doors opened onto a Shop with the Runeforge up. The crash
recorder says the page was closed by iOS while the phone itself still had 2 GB free, so it is the page's own size.

How it was measured: a temporary GitHub job ran the real build in the iPhone simulator and read `footprint`, `vmmap` and
WebKit's own layer list at each step. Main and this branch ran side by side. A simulator is not a phone: the differences
carry over, the exact totals may not.

What took the memory, and what changed:

- **The browser compiled the whole script's top level** (72 to 111 MB of machine code). A loop at the top level of the 12 MB
  script makes JavaScriptCore compile all of it. `coldTopLevelPlugin` moves such loops into functions.
- **The script was held at two bytes a character** because of a few curly quotes. `asciiBundlePlugin` escapes them.
- **The background engine stayed open** with its strength data. A phone closes it after 3 s idle.
- **Full-screen layers nobody needed** (12 MB each at 2622 x 1206): the Runeforge's backdrop was 2.2 screens each way, its 60
  embers were 60 layers, the lobby rail and the Ancient plate had boxes the size of the board, and hero select drew two
  backdrops under its own opaque painting.
- **Each loaded sound left two extra full-size copies** for the collector. The fold now reuses one buffer.

Tried and dropped: the doors' 18x dive (WebKit does not repaint a layer at its zoomed size), `json.stringify` (no change),
trimming the CSS or splitting the main script (both are the game itself, spread thin).

To find the next one: a layer is as big as its element's box, not what it paints. An `inset: 0` wrapper that only places a
small child costs a full screen as soon as WebKit gives it a layer.
