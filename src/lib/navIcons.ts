// The section icons (docs/visual-overhaul.md): solid and two-tone. `main` is the solid shape, `accent` a second shape
// at lower strength, both in the text color, so one drawing works muted, white or gold. A 24 grid, square corners,
// the site's clipped bottom-right corner, and 12 degrees for anything that leans. Drawn by components/ui/NavIcon.tsx.
// The small line icons are in components/ui/Icon.tsx.
import { GAMECUBE } from "./gamecubeIcon";

export type NavIconArt = { main: string; accent: string };

export const NAV_ICONS = {
  /** A house: the site's front door. */
  feed: { main: "M4.5 13.2 12 7l7.5 6.2v5.3l-3 3h-2.3v-6H9.8v6H4.5z", accent: "M12 1.8 23 10.9l-1.9 2.2L12 5.6l-9.1 7.5L1 10.9z" },
  search: { main: "M6.5 2h7L18 6.5v7L13.5 18h-7L2 13.5v-7zM7.6 4.7 4.7 7.6v4.8l2.9 2.9h4.8l2.9-2.9V7.6l-2.9-2.9zM18 15.3l4.7 4.7-2.7 2.7-4.7-4.7z", accent: "M7.6 4.7 4.7 7.6v4.8l2.9 2.9h.7L10.6 4.7z" },
  /** Two speech plates. */
  discuss: { main: "M1.5 3H16v8.5L13 14.5H8.5L4.5 18.5v-4h-3z", accent: "M18 7.5h4.5v11h-2.7V22.5l-4-4H9L11 16.5h3L18 12.4z" },
  /** A calendar, two days marked. */
  events: { main: "M2.5 10.2h19v8.3l-3 3h-16zM7 12.8 6 17.5h4l1-4.7zM14 12.8l-1 4.7h4l1-4.7zM6 2h3v2H6zM15 2h3v2h-3z", accent: "M2.5 4h19v4.7h-19z" },
  /** Upright clips, one in front. */
  reels: { main: "M5.5 2h13v17l-3 3h-10zM9.5 8v8l6-4z", accent: "M1.5 5H4v14H1.5zM20 5h2.5v14H20z" },
  play: GAMECUBE,
  /** An arcade stick. */
  arcade: { main: "M8 1.5h4.4l2.4 2.4v3.6l-2.4 2.4H8L5.6 7.5V3.9zM2 14.5h20v4.5l-3 3H2zM15 17v2.5h3.5V17z", accent: "M9.8 9.9h2.6l-1 4.6H8.8zM15 17h3.5v2.5H15zM15.5 11.5h4v3h-4z" },
  /** A sprout. */
  newPlayers: { main: "M10.7 22V8.8L16 3h6.5v4.5L17.5 13h-4.2v9z", accent: "M9.2 16.5H6L1.5 12V7.5h3.7l4 4.2z" },
  /** Steps up. */
  improve: { main: "M17.5 1.5 23 8.5h-2.8v10l-3 3h-2.4v-13H12z", accent: "M2 15.5h4.8v6H2zM8.3 11.3h5v10.2h-5z" },
  /** A stopwatch. */
  practice: { main: "M8.5 5.5h7l5 5v6.5l-5 5h-7l-5-5v-6.5zM12 8.2v5.6h5.7v-2.2l-3.4-3.4z", accent: "M8.7 1.5h6.6V4H8.7zM19.3 4l2.2 2.2-1.5 1.5-2.2-2.2zM13.3 9.5h.5l2.6 2.6v.4h-3.1z" },
  /** A trophy: past champions. */
  history: { main: "M6.7 2h10.6v8L14 13.5h-.7V17h4.2v2l-2.5 2.5H6.5V17h4.2v-3.5H10L6.7 10z", accent: "M5.2 4v2.4H3.9v1.7l1.3 1.2v3.1L1.5 9.2V4zM18.8 4v2.4h1.3v1.7l-1.3 1.2v3.1l3.7-3.2V4z" },
  messages: { main: "M2 8.6 12 15l10-6.4V17l-3 3H2z", accent: "M2 4h20v2.6L12 13 2 6.6z" },
  profile: { main: "M9.7 2h4.6L17 4.7v4.1l-2.7 2.7H9.7L7 8.8V4.7zM2.5 16 5 13.5h8.4l-1.7 8H2.5z", accent: "M14.9 13.5H19l2.5 2.5v2.5l-3 3h-5.3z" },
  /** A graduation cap. */
  learn: { main: "M12 2.5 23.5 8.7 12 15 .5 8.7z", accent: "M4.8 13 12 17l7.2-4v5l-3 3H7.8l-3-3zM20.7 12.2l2-1.1V19h-2z" },
  /** The select screen: slots, picked ones lit. */
  characters: { main: "M2.5 2.5h8.7v8.7H2.5zM12.8 12.8h8.7v5.7l-3 3h-5.7z", accent: "M12.8 2.5h8.7v8.7h-8.7zM2.5 12.8h8.7v8.7H2.5z" },
  /** A move's frames, the ones that hit lit. */
  frames: { main: "M1.5 6.5h4.2v11H1.5zM18.3 6.5h4.2v8l-3 3h-1.2z", accent: "M7.1 3h4.2v18H7.1zM12.7 3h4.2v18h-4.2z" },
  /** An open book. */
  glossary: { main: "M1.5 3.5 11.2 5.6v16L1.5 19.5zM4 8v2l4.7 1V9zM4 12v2l4.7 1v-2z", accent: "M22.5 3.5 12.8 5.6v16l6.7-1.4 3-3.6z" },
  /** A screen. */
  watch: { main: "M1.5 3h21v11.5l-3 3h-18zM9.5 6v8.5l6.5-4.25z", accent: "M6.5 19.2h11v2.6h-11z" },
  /** A chart climbing: this week's trending videos. */
  trending: { main: "M2 22V13.5h4.5V22zM8.7 22V9.5h4.5V22zM15.4 22V5.5H22V19l-3 3z", accent: "M2 9.2 9.5 3.4l3 2.2 4.3-3.4 1.5 1.9-5.7 4.5-3-2.2-6.1 4.7z" },
  /** A shelf of videos. */
  vods: { main: "M2 8.7h20V19l-3 3H2zM9.5 11v8.5l6.5-4.25z", accent: "M6.5 1.8h11v2h-11zM4.2 5.2h15.6v2H4.2z" },
} satisfies Record<string, NavIconArt>;

export type NavIconName = keyof typeof NAV_ICONS;
