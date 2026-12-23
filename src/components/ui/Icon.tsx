// Small line icons, used instead of emoji and typed arrows (those look different on every phone). One style
// (docs/visual-overhaul.md): a 24 grid, 2px strokes, square ends, sharp joins, clipped corners instead of round ones,
// the color and size of the text around them. Add a new one here rather than drawing it in a component.
// The big two-tone section icons are in lib/navIcons.ts.
import type { ReactNode } from "react";
import { GAMECUBE } from "@/lib/gamecubeIcon";

const OCTAGON = "M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z";
const BELL = "M6.5 17V8.5l3-3h5l3 3V17M4.5 18h15";
const EYE = "M2.5 12 8 6h8l5.5 6-5.5 6H8z";
const SLASH = "M4 4l16 16";
/** Shapes that are filled rather than drawn in lines. */
const solid = (d: string) => <path d={d} fill="currentColor" stroke="none" fillRule="evenodd" />;

const PATHS = {
  /** Where: a setup, a venue. */
  pin: (
    <>
      <path d="M12 21 5 13V7l4-4h6l4 4v6z" />
      <path d="M11 9h2v2h-2z" />
    </>
  ),
  /** Waiting, or a time. */
  clock: (
    <>
      <path d={OCTAGON} />
      <path d="M12 7.5V12l3 2.5" />
    </>
  ),
  /** On stream. */
  video: (
    <>
      <path d="M3 6h12v9l-3 3H3z" />
      <path d="M17.5 11 21 8.5v7L17.5 13" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  /** Light theme. */
  sun: (
    <>
      <path d="M10.3 8h3.4L16 10.3v3.4L13.7 16h-3.4L8 13.7v-3.4z" />
      <path d="M12 3v1M12 20v1M3 12h1M20 12h1M5.6 5.6l.7.7M17.7 17.7l.7.7M5.6 18.4l.7-.7M17.7 6.3l.7-.7" />
    </>
  ),
  /** Dark theme. */
  moon: <path d="M11 3.5 5 8v7.5l5 5h6.5l3.5-4-6-1-3-4.5z" />,
  /** Online. */
  globe: (
    <>
      <path d={OCTAGON} />
      <path d="M3.5 12h17M12 3.5 8.5 8v8l3.5 4.5 3.5-4.5V8z" />
    </>
  ),
  trophy: (
    <>
      <path d="M7.5 3.5h9V10L13.5 13h-3l-3-3z" />
      <path d="M7 5.5H3.5V8L7 10.5M17 5.5h3.5V8L17 10.5M12 13.5V19M8 20h8" />
    </>
  ),
  /** A message from the host. */
  megaphone: (
    <>
      <path d="M3.5 9.5H8L16 5v14l-8-4.5H3.5z" />
      <path d="M20 10v4M7 15.5V20h3" />
    </>
  ),
  /** A reported result, a list. */
  clipboard: (
    <>
      <path d="M8 5H5v16h11l3-3V5h-3" />
      <path d="M9 3h6v4H9zM9 11.5h6M9 16h3" />
    </>
  ),
  /** A person: a walk-in. */
  user: (
    <>
      <path d="M10.2 3.5h3.6L16 5.7v3.6l-2.2 2.2h-3.6L8 9.3V5.7z" />
      <path d="M4 20.5V18l3-3h10l3 3v2.5" />
    </>
  ),
  phone: (
    <>
      <path d="M6.5 3h11v15l-3 3h-8z" />
      <path d="M10.5 17h1.5" />
    </>
  ),
  file: (
    <>
      <path d="M5.5 3H14l4.5 4.5V21h-13z" />
      <path d="M13.5 3.5V8H18" />
    </>
  ),
  calendar: (
    <>
      <path d="M3.5 5.5h17V17L17 20.5H3.5z" />
      <path d="M4 10.5h16M8 3v2M16 3v2" />
    </>
  ),
  printer: (
    <>
      <path d="M7 8.5V3.5h10v5M6.5 17h-3V8.5h17V17h-3" />
      <path d="M7 13.5h10V21H7z" />
    </>
  ),
  /** Again: the next edition of a weekly. */
  repeat: (
    <>
      <path d="m16.5 3 3.5 3.5-3.5 3.5M4 11V6.5h15" />
      <path d="M7.5 21 4 17.5 7.5 14M20 13v4.5H5" />
    </>
  ),
  /** Needs attention: a player asking for the host. */
  alert: (
    <>
      <path d={OCTAGON} />
      <path d="M12 8v4.5M12 16h.01" />
    </>
  ),
  /** About, more information. */
  info: (
    <>
      <path d={OCTAGON} />
      <path d="M12 11.5V16M12 8h.01" />
    </>
  ),
  /** A reminder sent to someone. */
  bell: (
    <>
      <path d={BELL} />
      <path d="M10.5 22h3M12 4V3" />
    </>
  ),
  /** Talk: replies, discussion, Discords. */
  chat: <path d="M3.5 4.5h17V13L17 16.5h-6L6.5 21v-4.5h-3z" />,
  /** Clips and reels. */
  play: (
    <>
      <path d="M3 4.5h18v12L18 19.5H3z" />
      {solid("M9.5 7.8v8.4l6.5-4.2z")}
    </>
  ),
  /** Playing: your sets, netplay. The GameCube controller from the Play tab, filled (Matthew, round 467). */
  gamepad: (
    <>
      {solid(GAMECUBE.main)}
      <path d={GAMECUBE.accent} fill="currentColor" stroke="none" opacity="0.5" />
    </>
  ),
  /** Private or protected. */
  lock: (
    <>
      <path d="M4.5 11h15v6.5l-3 3h-12z" />
      <path d="M8 10.5V6l2.5-2.5h3L16 6v4.5" />
    </>
  ),
  heart: <path d="M12 20.5 3.5 12V7.5L6.5 4.5H9l3 3 3-3h2.5l3 3V12z" />,
  mail: (
    <>
      <path d="M3 5.5h18V16l-3 3H3z" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  bookmark: <path d="M6 3.5h12V20l-6-4.5L6 20z" />,
  /** A crew, a doubles partner. */
  users: (
    <>
      <path d="M7.5 5h3.2L12.5 6.8V10l-1.8 1.8H7.5L5.7 10V6.8z" />
      <path d="M2.5 20v-2L5 15.5h8.2l2.5 2.5v2M16 4.5h1.5l2 2v3l-2 2H16M18.5 15.5 21.5 18v2" />
    </>
  ),
  /** Muted. */
  bellOff: (
    <>
      <path d={BELL} />
      <path d="M10.5 22h3" />
      <path d={SLASH} />
    </>
  ),
  /** A photo. */
  image: (
    <>
      <path d="M3 4.5h18v12L18 19.5H3z" />
      <path d="M8 9h.01M4 17l5.5-5 3.5 3.5 3-3 4 3.5" />
    </>
  ),
  /** Shown. */
  eye: (
    <>
      <path d={EYE} />
      <path d="M11 11h2v2h-2z" />
    </>
  ),
  /** Hidden until tapped: a spoiler. */
  eyeOff: (
    <>
      <path d={EYE} />
      <path d={SLASH} />
    </>
  ),
  /** Rankings, records. */
  chart: solid("M4 12h4v9H4zM10 3h4v18h-4zM16 8h4v13h-4z"),

  // Direction. Arrows go somewhere; chevrons open, close or page; triangles show movement or play.
  arrowRight: <path d="M4 12h14.5M13 5.5l6.5 6.5-6.5 6.5" />,
  arrowLeft: <path d="M20 12H5.5M11 5.5 4.5 12l6.5 6.5" />,
  arrowUp: <path d="M12 20V5.5M5.5 11 12 4.5l6.5 6.5" />,
  arrowDown: <path d="M12 4v14.5M5.5 13l6.5 6.5 6.5-6.5" />,
  /** Leaves Smashy. */
  external: <path d="M7 17 17 7M8 6h10v10" />,
  chevronRight: <path d="m9 5 7 7-7 7" />,
  chevronLeft: <path d="m15 5-7 7 7 7" />,
  chevronUp: <path d="m5 15.5 7-7 7 7" />,
  chevronDown: <path d="m5 8.5 7 7 7-7" />,
  triangleUp: solid("M12 5.5 21 18.5H3z"),
  triangleDown: solid("M12 18.5 3 5.5h18z"),
  triangleRight: solid("M6 3.5 20 12 6 20.5z"),
  triangleLeft: solid("M18 3.5 4 12l14 8.5z"),

  // Doing something.
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  search: <path d="M7.5 3.5h5L16.5 7.5v5l-4 4h-5l-4-4v-5zM15.5 15.5l5 5" />,
  menu: <path d="M4 6h16M4 12h16M4 18h11" />,
  more: solid("M3 10h4v4H3zM10 10h4v4h-4zM17 10h4v4h-4z"),
  share: <path d="M12 15V4.5M7 8.5l5-5 5 5M4.5 13v7.5h12l3-3V13" />,
  reply: <path d="M9.5 4.5 4 10l5.5 5.5M5 10h15v6.5l-3 3h-4" />,
  repost: (
    <>
      <path d="M2.5 8.5 6 5l3.5 3.5M6 6.5v11h6" />
      <path d="m14.5 15.5 3.5 3.5 3.5-3.5M18 17.5v-11h-6" />
    </>
  ),
  undo: <path d="M8.5 4 4 8.5 8.5 13M5 8.5h11l4 4v3l-4 4H8" />,
  redo: <path d="M15.5 4 20 8.5 15.5 13M19 8.5H8l-4 4v3l4 4h8" />,
  /** Start again. */
  refresh: <path d="M19.5 3.5v5h-5M19 8l-3.5-3.5h-7l-4.5 4.5v6l4.5 4.5h7L20 15" />,
  filter: <path d="M4 6h16M7.5 12h9M11 18h2" />,
  settings: (
    <>
      <path d="M12 2.7 20 7.3v9.4L12 21.3 4 16.7V7.3z" />
      <path d="M10 10h4v4h-4z" />
    </>
  ),
  edit: <path d="M4 20v-4.5L15.5 4 20 8.5 8.5 20zM13 6.5l4.5 4.5" />,
  scissors: <path d="M3.5 4.5h4v4h-4zM3.5 15.5h4v4h-4zM8.5 8.5 20 18M8.5 15.5 20 6" />,
  pause: solid("M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"),
  skipBack: solid("M4 4h3.5v16H4zM20 4v16L8.5 12z"),
  skipForward: solid("M16.5 4H20v16h-3.5zM4 4l11.5 8L4 20z"),
  volume: <path d="M3.5 9H7l5-4.5v15L7 15H3.5zM16 9.5v5M20 7v10" />,
  volumeOff: <path d="M3.5 9H7l5-4.5v15L7 15H3.5zM16 9.5l5 5M21 9.5l-5 5" />,
  expand: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  trash: <path d="M4 6.5h16M9 6V3.5h6V6M6 7v14h9l3-3V7M10.5 11v5.5M13.5 11v5.5" />,
  link: <path d="M10 7H6.5L3 10.5v3L6.5 17H10M14 7h3.5l3.5 3.5v3L17.5 17H14M8.5 12h7" />,
  eraser: <path d="M3.5 14 13 4.5l7 7-8.5 8.5H8zM8.5 9l7 7" />,
  /** Fixed in place on the board. */
  pushpin: <path d="M8 3.5h8M9 4v6l-3 3.5V15h12v-1.5L15 10V4M12 15.5V21" />,
  /** The board's tools. */
  cursor: <path d="M5 4 20 10.5l-6.5 2.5L11 19.5z" />,
  highlighter: <path d="M8 13 15.5 4 20 8l-8 8.5H8zM8 16.5 4.5 20H9M14 20h6" />,
  line: <path d="M5 19 19 5" />,
  box: <path d="M3.5 5.5h17V15l-3.5 3.5H3.5z" />,
  type: <path d="M5 8V5h14v3M12 5v14M9.5 19h5" />,
  note: <path d="M4 4h16v11.5L15.5 20H4zM8 9h8M8 13h4" />,
  curve: <path d="M4 18.5h5l6-11h5M16.5 4 20 7.5 16.5 11" />,
  download: <path d="M12 4v10.5M7 10.5l5 5 5-5M4.5 16v4.5h12l3-3V16" />,
  /** Steps that branch. */
  flow: <path d="M3.5 9.5h5v5h-5zM15.5 3.5h5v5h-5zM15.5 15.5h5v5h-5zM9 12h3M12 6v12M12 6h3M12 18h3" />,

  // Marks.
  star: <path d="m12 3.5 2.5 5.8 6.3.5-4.8 4.1 1.5 6.1L12 16.7 6.5 20 8 13.9 3.2 9.8l6.3-.5z" />,
  /** A streak, something hot. */
  flame: <path d="M12.5 3 5.5 11v5.5l4 4h5l4-4V11L16 8.5 13.5 11z" />,
  /** Quick, a run of answers. */
  bolt: <path d="M13.5 3 5 13.5h6L10 21l9-10.5h-6z" />,
  /** Live, or a bullet that matters: the site's slant. */
  dot: solid("M7.5 6h12l-3 12h-12z"),
  /** Not done yet (the pair of check). */
  stop: <path d="M6 6h12v12H6z" fill="currentColor" stroke="none" />,
  fit: <path d="M13 5h6v6M19 5l-5.5 5.5M11 19H5v-6M5 19l5.5-5.5" />,
  stage: <path d="M7.5 8H21l-4.5 8H3z" />,
  diamond: <path d="M12 3.5 20.5 12 12 20.5 3.5 12z" />,
  plate: <path d="M7 6h10l4 4v4l-4 4H7l-4-4v-4z" />,
  spark: <path d="M12 4v16M5 8l14 8M19 8 5 16" />,
  upload: <path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4 16v4h13l3-3v-1" />,
  grid: <path d="M4 4h16v13l-3 3H4zM4 12h16M12 4v16" />,
  grip: <path d="M8 5h3v3H8zM13 5h3v3h-3zM8 10.5h3v3H8zM13 10.5h3v3h-3zM8 16h3v3H8zM13 16h3v3h-3z" fill="currentColor" stroke="none" />,
  indent: <path d="M4 12h11M11 7.5l4.5 4.5-4.5 4.5M20 5v14" />,
  outdent: <path d="M20 12H9M13 7.5 8.5 12l4.5 4.5M4 5v14" />,
  ring: <path d="M9.5 6h5L18 9.5v5L14.5 18h-5L6 14.5v-5z" />,
  target: (
    <>
      <path d={OCTAGON} />
      {solid("M10.3 8h3.4L16 10.3v3.4L13.7 16h-3.4L8 13.7v-3.4z")}
    </>
  ),
  smile: (
    <>
      <path d={OCTAGON} />
      <path d="M9 9.5h.01M15 9.5h.01M8 14l2 2h4l2-2" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

/**
 * `label` names the icon for screen readers when it carries meaning on its own; without one it's decoration.
 * `filled` fills the outline in: a liked heart, a saved bookmark, a lit star.
 */
export default function Icon({ name, label, filled = false, className = "" }: { name: IconName; label?: string; filled?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeMiterlimit="10"
      className={`inline-block shrink-0 align-[-0.125em] ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {PATHS[name]}
    </svg>
  );
}
