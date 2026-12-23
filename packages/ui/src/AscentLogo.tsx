/**
 * The ASCENT brand lockup — the gold mark plus the wordmark — shared by every surface that shows it.
 *
 * Extracted from `Title.tsx` (2026-08-22) when hero select adopted the same logo in place of its plain
 * "THE ASCENT" heading: two copies of the markup would drift the moment the mark art or the wordmark text
 * changed, and the wordmark is owner-editable (`titleTextConfig`), so drift was a matter of when.
 *
 * Each surface passes its own `className` and owns ALL of its sizing/animation. Deliberately: the title's
 * `.titlelogo` is driven by the 🏔️ tuner's global `--title-*` vars (offset, float, mark size), and inheriting
 * those anywhere else would mean tuning the home screen silently dragged the hero-select logo with it.
 */
import { publicArt } from './phoneArt';
import { getTitleText } from './titleTextConfig';
import { FadeImg } from './FadeImg';

// The brand mark (owner art, `Reference Art/Ascent Logo.png`, refreshed 2026-10-25; the same file is the
// boot splash `ascenticon.png`). Public-folder art carries BASE_URL: itch serves from a CDN sub-path, so a
// root-absolute '/frames/…' 404s there.
export const TITLE_LOGO_SRC = publicArt('frames/title-logo.png');

export function AscentLogo({ className, headingClass = 'disp titleword' }: { className: string; headingClass?: string }) {
  return (
    <div className={className}>
      <FadeImg className="crest" src={TITLE_LOGO_SRC} alt="" aria-hidden="true" draggable={false} />
      <h1 className={headingClass}>{getTitleText().wordmark}</h1>
    </div>
  );
}
