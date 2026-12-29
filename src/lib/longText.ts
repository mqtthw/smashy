/** How many characters fit on a line of a post on a phone, roughly. */
const PER_LINE = 40;

/** Whether a text probably takes more than `lines` lines on a phone (a guess for the first paint; the page measures it after). */
export function probablyLong(text: string, lines = 4): boolean {
  let used = 0;
  for (const line of text.trim().split("\n")) {
    used += Math.max(1, Math.ceil(line.length / PER_LINE));
    if (used > lines) return true;
  }
  return false;
}
