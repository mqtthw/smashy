/** The line that opens the rest of a list, and closes it again (round 1625): it used to vanish once pressed, which
    left the keyboard nowhere and the long list with no way to fold it back. Goes in a <details className="group">. */
export default function MoreSummary({ more, fewer }: { more: string; fewer: string }) {
  return (
    <summary className="cursor-pointer py-1 text-sm font-semibold text-brand">
      <span className="group-open:hidden">{more}</span>
      <span className="hidden group-open:inline">{fewer}</span>
    </summary>
  );
}
