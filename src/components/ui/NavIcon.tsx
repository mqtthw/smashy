// A section's icon: solid, two-tone, in the text color (art in lib/navIcons.ts). Always decoration: the link or
// button around it carries the name. Safe on the server.
import { NAV_ICONS, type NavIconArt, type NavIconName } from "@/lib/navIcons";

/** Pass a tab's `icon`, or the name of one. Sized by `className` (the text's size without one). */
export default function NavIcon({ icon, className = "size-[1em]" }: { icon: NavIconArt | NavIconName; className?: string }) {
  const art = typeof icon === "string" ? NAV_ICONS[icon] : icon;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" fillRule="evenodd" className={`nav-icon shrink-0 ${className}`}>
      <path d={art.accent} className="nav-icon-accent" opacity="0.5" />
      <path d={art.main} />
    </svg>
  );
}
