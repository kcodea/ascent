import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// R-HUD-HEROPOWER-NAME-01 (owner 2026-11-04: "certain portraits block the name of the hero power, can we move it
// above?"), now R-HUD-POWER-COUNTERS-01 (owner 2026-12-03): the main hero power's COUNTERS live in one header column
// (`.hphead`) ABOVE the power art, out of flow, so the hero portrait's art and FX (which reach up under the power) never
// cover them, the art never shifts, and no counter ever sits on the art. The hover tip opens from the top of the column.
// Phone / touch zoom grow the column upward.
// NO NAME PILL (owner 2026-12-03: "Mouse over doesn't even need to show name cause it shows tooltip anyways so don't do
// that"): the main power draws no name pill at all, not even on hover, focus or a touch hold; the hover tip's title band
// names it. The cost coin is back on the medallion (inside `.hpwrap`).

const read = (f: string): string => readFileSync(join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const src = (): string => readFileSync(join(__dirname, 'StatusBar.tsx'), 'utf8');
const MAIN = '.statusbar .heropanel:not(.heropanel2):not(.equipslot)';

function body(css: string, selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|[}\\s])${esc}\\s*\\{([^}]*)\\}`).exec(css);
  return m?.[1] ?? '';
}

/** The main power's header column markup, from `<div className="hphead">` to its hover tip. */
function headColumn(): string {
  const m = /<div className="hphead">([\s\S]*?)<div className="herotip" role="tooltip">/.exec(src());
  return m?.[1] ?? '';
}

describe('R-HUD-HEROPOWER-NAME-01: the hero power counters sit above the art', () => {
  const styles = read('styles.css');

  it('the header column is out of flow and anchored to the top of the panel', () => {
    const b = body(styles, `${MAIN} > .hphead`);
    expect(b).toMatch(/position:\s*absolute/);
    expect(b).toMatch(/bottom:\s*calc\(100%/);
    expect(b).toMatch(/transform-origin:\s*calc\(64 \* var\(--u\)\) 100%/); // the medallion's bottom centre
    // Never left of the medallion (owner 2026-12-03): left edge on the medallion's, at least its width, growing right.
    expect(b).toMatch(/left:\s*0;/);
    expect(b).toMatch(/min-width:\s*100%/);
  });

  it('the counters are in that column', () => {
    expect(headColumn()).toMatch(/<div className="hpsub">/);
  });

  it('there is no name pill: no markup, no styles, no hover / focus / touch reveal', () => {
    const head = headColumn();
    expect(head).not.toBe('');
    expect(head).not.toMatch(/hptitle|hplabel/);
    expect(styles).not.toMatch(/\.hptitle/);
    expect(styles).not.toMatch(/> \.hphead \.hplabel/);
    for (const f of ['phoneLayout.css', 'touchUi.css', 'hitShapes.css']) expect(read(f), f).not.toMatch(/\.hphead \.hplabel|\.hptitle/);
  });

  it('the hover tip opens just above the column, and still names the power', () => {
    expect(body(styles, `${MAIN} > .hphead > .herotip`)).toMatch(/bottom:\s*calc\(100% \+ 10 \* var\(--u\)\)/);
    expect(src()).toMatch(/<div className="herotip-head">\s*<b>\{grantQuestDef\?\.name \?\? grantRuneDef\?\.name \?\? \(rosslerFace \? ROSSLER_FACE_NAME\[rosslerFace\] : power\.name\)\}<\/b>/);
  });

  it('the cost coin is on the medallion', () => {
    expect(src()).toMatch(/<div className="hpwrap">[\s\S]*?<\/button>[\s\S]*?className="hpcost"[\s\S]*?<div className="hphead">/);
    expect(headColumn()).not.toMatch(/hpcost/);
  });

  it('phone and touch zoom grow the column upward', () => {
    expect(body(read('phoneLayout.css'), `html[data-phone-layout] ${MAIN} > .hphead`)).toMatch(/transform-origin:\s*50% 100%/);
    expect(body(read('touchUi.css'), `html[data-touch-ui][data-phone-zoom] ${MAIN} > .hphead`)).toMatch(/transform-origin:\s*50% 100%/);
  });
});
