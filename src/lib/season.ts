// Holiday touches (docs/seasonal-themes-plan.md): something on the logo, something light in the background and one small
// surprise. The script in app/layout.tsx puts data-season on <html> from the visitor's own date before the page is
// drawn, so a theme starts and stops by itself. The looks are in app/look/season.css.

export const SEASON_KEY = "smashy-season"; // "off": this person doesn't want them

/** First and last day, both included: [month, day]. */
export const SEASONS = {
  christmas: { from: [12, 1], to: [12, 29] },
  newyear: { from: [12, 30], to: [1, 5] },
} as const satisfies Record<string, { from: readonly [number, number]; to: readonly [number, number] }>;
export type Season = keyof typeof SEASONS;

/** The holiday on a day, if any. A season may run over the new year. */
export function seasonOn(month: number, day: number): Season | null {
  const at = month * 100 + day;
  for (const [name, { from, to }] of Object.entries(SEASONS)) {
    const a = from[0] * 100 + from[1];
    const b = to[0] * 100 + to[1];
    if (a <= b ? at >= a && at <= b : at >= a || at <= b) return name as Season;
  }
  return null;
}

/** What the page should show: the address first (?season=christmas), then the person's own switch, then the date. */
export function seasonFor(search: string, saved: string | null | undefined, now: Date): Season | null {
  const asked = new URLSearchParams(search).get("season");
  if (asked) return asked in SEASONS ? (asked as Season) : null;
  return saved === "off" ? null : seasonOn(now.getMonth() + 1, now.getDate());
}

export function applySeason(season: Season | null, root: HTMLElement) {
  if (season) root.setAttribute("data-season", season);
  else root.removeAttribute("data-season");
}

const BURST_KEY = "smashy-new-year"; // the last year someone was greeted in

/** Is it the first time this browser opens Smashy in the new year? Says yes once. ?season=newyear always does. */
export function burstDue(now: Date, search: string): boolean {
  if (new URLSearchParams(search).get("season") === "newyear") return true;
  const year = String(now.getFullYear());
  if (now.getMonth() !== 0) return false; // December 30 and 31: not yet
  try {
    if (localStorage.getItem(BURST_KEY) === year) return false;
    localStorage.setItem(BURST_KEY, year);
    return true;
  } catch {
    return false;
  }
}

/** Pages where nothing may fall behind what people are doing: games, Reels, stage striking, and live brackets and their screens. */
const QUIET = /^\/(arcade\/.|reels(\/|$)|strike(\/|$)|brackets\/.|host\/set\/|host\/[^/]+\/(bracket|commentary|embed|poster|screen)(\/|$))/;
export const quietPage = (path: string) => QUIET.test(path);

/** The same as seasonFor, before the page is drawn. ?season=christmas shows one early, ?season=off none. */
export const SEASON_SCRIPT = `try{var sq=/[?&]season=([a-z]+)/.exec(location.search),sn=sq&&sq[1];if(!sn&&localStorage.getItem("${SEASON_KEY}")!=="off"){var sd=new Date(),sa=(sd.getMonth()+1)*100+sd.getDate();${JSON.stringify(
  Object.entries(SEASONS).map(([n, { from, to }]) => [n, from[0] * 100 + from[1], to[0] * 100 + to[1]]),
)}.forEach(function(s){if(s[1]<=s[2]?sa>=s[1]&&sa<=s[2]:sa>=s[1]||sa<=s[2])sn=sn||s[0]})}if(sn&&sn!=="off")document.documentElement.setAttribute("data-season",sn)}catch(e){}`;
