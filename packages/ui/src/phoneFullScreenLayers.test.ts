import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** R-PERF-LAYER-SIZE-01: on a phone, a strip of the screen never costs a whole-screen layer, nor does a hidden picture. */
const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8').replace(/\r\n/g, '\n');
const GATE = 'html[data-touch-ui][data-phone-gpu]';

describe('full-screen layers on a phone', () => {
  it("the docked rail's box is the strip, and its seats still count from the board's own corner", () => {
    const rail = new RegExp(`${GATE.replace(/[[\]]/g, '\\$&')}:root \\.lobbyrail\\.lrv-docked:not\\(\\.guidesview\\) \\{ left: (\\d+)%; \\}`).exec(css);
    const seats = /\.lobbyrail\.lrv-docked:not\(\.guidesview\) \.lobbyseats \{ inset: 0 auto auto -(\d+)%; width: 0; height: 0; \}/.exec(css);
    expect(rail).not.toBeNull();
    expect(seats).not.toBeNull();
    const left = Number(rail![1]) / 100; // of the board's width
    const back = Number(seats![1]) / 100; // of the rail's width, which is what the board has left
    expect(left).toBeGreaterThanOrEqual(0.7);
    expect(left - back * (1 - left)).toBeCloseTo(0, 9);
  });

  it("the Ancient plate's box is a point at the centre its seat counts from", () => {
    expect(css).toContain(`${GATE} .anc-plate { inset: 50% auto auto 50%; width: 0; height: 0; }`);
    const plate = readFileSync(join(__dirname, 'ancients/ancientPlate.css'), 'utf8');
    // The only percentages in the seat's place are the box's own 50%; any other would move once the box is a point.
    const vars = plate.slice(plate.indexOf('.anc-plate {'), plate.indexOf('.anc-plate-seat {'));
    expect(vars.match(/calc\(\d+%/g)).toEqual(['calc(50%', 'calc(50%']);
    expect(plate.slice(plate.indexOf('.anc-plate-seat {'), plate.indexOf('.anc-plate-seat img'))).not.toContain('%');
  });

  it("hero select's opaque painting drops both backdrops under it, and only where it is up", () => {
    const at = css.indexOf(`${GATE} .hsph-bd:has(~ .hs-location) .ph-steady,`);
    expect(at).toBeGreaterThan(0);
    expect(css.slice(at, at + 260)).toContain(`${GATE} .heroselect:has(> .hs-location) ~ .ph-steady { display: none; }`);
    const ground = readFileSync(join(__dirname, 'locationReveal/locationReveal.css'), 'utf8');
    expect(ground).toMatch(/\.hs-location \{ position: fixed; inset: 0;[^}]*background: #[0-9a-f]{6} /); // opaque from its first frame
  });
});
