// Reading back the alerts hosts and players send each other about an event ("Help needed: …", "Host: …"). Each is saved as
// a finished sentence in its reader's own language and cut to 200 characters, so the end of it can be missing. Server
// code only (it has all four languages).
import { LANGS, translate, type MessageKey } from "./i18n/core";

/** Alerts are cut to this when they're saved. */
const ALERT_MAX = 200;

/**
 * An alert by its first fixed words, in every language, as a PostgREST `or` filter on event_name. Unlike sentInAnyLanguage
 * (lib/i18n/recipients) it also finds one whose end was cut off.
 */
export function startsInAnyLanguage(key: MessageKey): string {
  return LANGS.map((lang) => {
    const [first, second] = translate(lang, key).split(/\{\w+\}/);
    const pattern = first ? `${first}%` : `%${second}%`; // a sentence that opens with a name: the words after it
    return `event_name.like."${pattern.replace(/"/g, '\\"')}"`;
  }).join(",");
}

/** What the host wrote, out of a saved "Host: <message> (<event>)" alert in any language. */
export function hostMessageText(alert: string, event: string): string {
  for (const lang of LANGS) {
    const [before, after] = translate(lang, "alert.ev.hostSays").split("{text}");
    if (!alert.startsWith(before)) continue;
    const text = alert.slice(before.length);
    const ending = after.replace("{event}", () => event);
    // The whole ending, or as much of it as fit.
    let cut = ending.length;
    if (alert.length >= ALERT_MAX) while (cut > 0 && !text.endsWith(ending.slice(0, cut))) cut--;
    return (text.endsWith(ending.slice(0, cut)) ? text.slice(0, text.length - cut) : text).trim();
  }
  return alert;
}
