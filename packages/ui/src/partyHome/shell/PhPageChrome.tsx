/**
 * A MENU PAGE's SHELL CHROME: the top nav, which `MenuSidebar` renders over a page on the menus. The backdrop and its page dim are `Game`'s (PhBackdrop.tsx): a page never brings its own.
 */
import { PhTopNav, type PhNavCurrent } from './PhTopNav';

export default function PhPageChrome({ current }: { current: PhNavCurrent }) {
  return (
    <PhTopNav current={current} />
  );
}
