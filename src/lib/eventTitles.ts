// Page titles and descriptions for tournaments, weeklies and a region's events (round 1640), in the words people
// search: "ssbu tournaments near me", "smash tournaments in Arizona". A name alone ("TGC WANTED #64") says neither
// the game nor the place. English only, like the other event page titles. Pure functions.
import { GAMES, type GameKey } from "./games";
import { regionName } from "./regions";

const SEARCH_NAME: Partial<Record<GameKey, string>> = { ultimate: "Smash Ultimate", pplus: "Project+", smash64: "Smash 64" };
const searchName = (g: GameKey) => SEARCH_NAME[g] ?? GAMES[g].short;

/** "Smash Ultimate", "Melee and Smash Ultimate", or "Smash Bros." for three games or more (or none known). */
function gamesPhrase(games: GameKey[]): string {
  const each = [...new Set(games)].map(searchName);
  return each.length === 0 || each.length > 2 ? "Smash Bros." : each.join(" and ");
}

const has = (name: string, word: string) => name.toLowerCase().includes(word.toLowerCase());

/** "SF Showdown #4: Smash Ultimate tournament in San Francisco"; "online" when there's no place. A city, or "tournament", that the name already has isn't repeated. */
export function upcomingTitle(t: { name: string; city: string | null; online: boolean; games: GameKey[] }): string {
  const place = t.city && !has(t.name, t.city) ? ` in ${t.city}` : "";
  return `${t.name}: ${t.online ? "online " : ""}${gamesPhrase(t.games)}${has(t.name, "tournament") ? "" : " tournament"}${place}`;
}

/** "TGC WANTED #64: weekly Smash Ultimate local in Brooklyn" */
export function weeklyTitle(w: { name: string; city: string; intervalDays: 7 | 14; games: { game: GameKey }[] }): string {
  return `${w.name}: ${w.intervalDays === 7 ? "weekly" : "biweekly"} ${gamesPhrase(w.games.map((g) => g.game))} local${has(w.name, w.city) ? "" : ` in ${w.city}`}`;
}

const WITH_THE = new Set(["GB", "NL", "AE", "PH", "DO"]);

/** "Arizona", "the Netherlands": a region's name after "in". */
export const inRegion = (code: string) => `${WITH_THE.has(code) ? "the " : ""}${regionName(code)}`;

/** The Events page for one region: its title and description. */
export function regionEventsText(code: string): { title: string; description: string } {
  const place = inRegion(code);
  return {
    title: `Smash tournaments in ${place}: locals and weeklies`,
    description: `Upcoming Super Smash Bros. tournaments and weeklies in ${place}: dates, places, sign-ups and results for Ultimate, Melee and more.`,
  };
}

/** An upcoming tournament's description: "Sun, Jan 3 at 2:30 PM CST · Spider House, 2908 Fruth St, Austin, TX · Melee, P+ · 23 signed up, sign-ups open". */
export function upcomingText(t: { date: string; time: string; venue: string | null; address: string | null; city: string | null; games: string; signedUp: number | null; open: boolean }): string {
  const place = t.address ?? t.city;
  const where = [t.venue && !(place && has(place, t.venue)) ? t.venue : null, place].filter(Boolean).join(", ") || "Location TBA";
  const signups = [t.signedUp ? `${t.signedUp} signed up` : null, t.open ? "sign-ups open" : null].filter(Boolean).join(", ");
  return [`${t.date} at ${t.time}`, where, t.games, signups].filter(Boolean).join(" · ");
}
