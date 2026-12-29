/** The sixteen carved runes (24 x 24 marks), four to a row: red = the cut, green = its glow. */
const RUNES = [
  'M8 2V22M8 7L16 2M8 13L16 8', 'M12 2V22M5 7L12 12L19 7', 'M6 2V22M18 2V22M6 12L18 12', 'M12 2L20 12L12 22L4 12Z',
  'M6 22L12 2L18 22M8 15H16', 'M12 2V22M4 9L20 15M20 9L4 15', 'M7 2V22M7 2L17 8L7 13', 'M5 22V6L12 2L19 6V22',
  'M12 2V22M12 6L19 12M12 12L5 18', 'M4 4L20 20M20 4L4 20M12 2V22', 'M7 22V2L17 12L7 22', 'M12 22V10M5 2L12 10L19 2',
  'M5 2L19 9L5 15L19 22', 'M12 2V22M6 6H18M8 18H16', 'M5 12A7 7 0 1 1 19 12A7 7 0 1 1 5 12M12 2V22', 'M6 2V22L18 12L6 6',
] as const;
const CELL = 256;

export function runeAtlas(): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = CELL * 4;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.lineCap = g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  RUNES.forEach((d, i) => {
    const p = new Path2D(d), x = (i % 4) * CELL + 56, y = (i >> 2) * CELL + 56;
    g.save();
    // The glow is the shadow of a mark drawn far off the canvas.
    g.setTransform(6, 0, 0, 6, x - 9000, y);
    g.shadowColor = '#0f0'; g.shadowOffsetX = 9000; g.strokeStyle = '#fff'; g.lineWidth = 3;
    for (const [blur, a] of [[14, 0.35], [40, 0.55]] as const) { g.shadowBlur = blur; g.globalAlpha = a; g.stroke(p); }
    g.restore();
    g.save();
    g.setTransform(6, 0, 0, 6, x, y);
    g.strokeStyle = '#f00'; g.lineWidth = 2;
    g.stroke(p);
    g.restore();
  });
  return c;
}
