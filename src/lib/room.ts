// The room behind every page (docs/visual-overhaul.md): the grid floor and the solid that turns beside the page.
// Each section has its own color and solid; a player can pick their own on Profile. Saved in this browser only, as one
// short line ("teal auto slow full"), which the script in app/layout.tsx puts on <html> before the page is drawn.

export const ROOM_KEY = "smashy-room";

export const ROOM_COLORS = ["blue", "teal", "orange", "green", "sky", "pink", "purple"] as const;
export const ROOM_SHAPES = ["globe", "star", "diamond", "block", "cut", "triangle", "twelve"] as const;
export type RoomColor = (typeof ROOM_COLORS)[number];
export type RoomShape = (typeof ROOM_SHAPES)[number];

export type Room = {
  color: RoomColor | "auto";
  shape: RoomShape | "auto";
  /** "auto" moves, unless the device asks for less motion. */
  motion: "auto" | "on" | "slow" | "off";
  view: "full" | "grid" | "plain";
};

export const ROOM_DEFAULT: Room = { color: "auto", shape: "auto", motion: "auto", view: "full" };

const ORDER = ["color", "shape", "motion", "view"] as const;
const ALLOWED: { [K in keyof Room]: readonly Room[K][] } = {
  color: ["auto", ...ROOM_COLORS],
  shape: ["auto", ...ROOM_SHAPES],
  motion: ["auto", "on", "slow", "off"],
  view: ["full", "grid", "plain"],
};
/** The mark on <html> for each choice; none when it's the usual one. */
const ATTR: Record<keyof Room, string> = { color: "data-room", shape: "data-room-shape", motion: "data-room-motion", view: "data-room-view" };

/** What's saved, with anything unknown read as the usual choice. */
export function readRoom(saved: string | null | undefined): Room {
  const parts = (saved ?? "").split(" ");
  const pick = <K extends keyof Room>(key: K): Room[K] => {
    const value = parts[ORDER.indexOf(key)] as Room[K];
    return ALLOWED[key].includes(value) ? value : ROOM_DEFAULT[key];
  };
  return { color: pick("color"), shape: pick("shape"), motion: pick("motion"), view: pick("view") };
}

export const writeRoom = (room: Room) => ORDER.map((key) => room[key]).join(" ");

export function applyRoom(room: Room, root: HTMLElement) {
  for (const key of ORDER) {
    if (room[key] === ROOM_DEFAULT[key]) root.removeAttribute(ATTR[key]);
    else root.setAttribute(ATTR[key], room[key]);
  }
}

/** The section's own solid (section names are lib/navActive.ts's). */
const SECTION_SHAPE: Record<string, RoomShape> = {
  feed: "globe",
  discuss: "star",
  events: "diamond",
  play: "block",
  learn: "cut",
  watch: "triangle",
  history: "twelve",
};
export const sectionShape = (section: string | null | undefined): RoomShape => SECTION_SHAPE[section ?? ""] ?? "globe";

/** How fast things move: 1, 0.4 or 0. */
export function roomSpeed(motion: Room["motion"], lessMotion: boolean): number {
  if (motion === "off") return 0;
  if (motion === "slow") return 0.4;
  return motion === "auto" && lessMotion ? 0 : 1;
}

/** Runs before the page is drawn (app/layout.tsx): the same marks as applyRoom. Unknown words match no rule. */
export const ROOM_SCRIPT = `try{var r=(localStorage.getItem("${ROOM_KEY}")||"").split(" ");${ORDER.map(
  (key, i) => `if(/^[a-z]+$/.test(r[${i}]||"")&&r[${i}]!=="${ROOM_DEFAULT[key]}")document.documentElement.setAttribute("${ATTR[key]}",r[${i}])`,
).join(";")}}catch(e){}`;
