// Whether a tap on a link starts a page change worth showing the progress bar for (components/PageMotion.tsx).

/** The parts of a click and its link that decide it. */
export type TappedLink = {
  href: string;
  target?: string | null;
  download?: boolean;
  /** ctrl, cmd, shift, alt, or not the main mouse button: the browser opens it somewhere else. */
  modified?: boolean;
  /** Next's <Link> takes the click over; a plain link loads a whole page, with the browser's own progress sign. */
  handled: boolean;
};

export function startsPageChange(link: TappedLink, here: string): boolean {
  if (!link.handled || link.modified || link.download) return false;
  if (link.target && link.target !== "_self") return false;
  let to: URL, from: URL;
  try {
    from = new URL(here);
    to = new URL(link.href, from);
  } catch {
    return false;
  }
  return to.origin === from.origin && (to.pathname !== from.pathname || to.search !== from.search);
}
