// Finding a start.gg tournament by its name from the search box (round 1585, Matthew: "I can't find the
// huge online P+ bracket ... without having to paste the link"). Plain logic, so it can be tested.
//
// start.gg's own name filter is loose: "cashbox 52" answers with 1,300 tournaments that have either word,
// newest first, and The Cashbox #52 isn't near the top. So start.gg is asked for one word only (the most
// telling one), and the rest of what was typed is matched here.

/** Words too common in tournament names to ask start.gg for. */
const COMMON = new Set(["the", "and", "for", "smash", "bros", "super", "weekly", "monthly", "online", "tournament", "edition", "series"]);

/** A name or a search as plain lower-case words: "The Cashbox #52: P+" -> ["the", "cashbox", "52", "p+"]. */
export function tournamentWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}+]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * The one word to ask start.gg for: the longest word of three letters or more that isn't a bare number
 * or a word half of all tournaments have. Null when nothing typed is worth asking about.
 */
export function startggNameTerm(q: string): string | null {
  const words = tournamentWords(q).filter((w) => w.length >= 3 && w.length <= 40 && /\p{L}/u.test(w));
  const telling = words.filter((w) => !COMMON.has(w));
  const pick = (telling.length ? telling : words).sort((a, b) => b.length - a.length)[0];
  return pick ?? null;
}

/** Whether every word typed is somewhere in the tournament's name ("cashbox 52" fits "The Cashbox #52: ..."). */
export function nameMatches(name: string, q: string): boolean {
  const have = tournamentWords(name);
  const want = tournamentWords(q);
  return want.length > 0 && want.every((w) => have.some((h) => (/^\d+$/.test(w) ? h === w : h.includes(w))));
}

/**
 * The last answer for each word asked, in this server's memory (round 1609): when start.gg can't be asked
 * (the site is busy, or a guest is past their limit), a word this server has answered before is still
 * answered. `max` words, each for `keepMs`. Per server, so a server that has just started knows none.
 */
export function answerMemory<T>(max = 300, keepMs = 24 * 3600_000) {
  const kept = new Map<string, { at: number; answer: T }>();
  return {
    remember(word: string, answer: T, now: number) {
      kept.delete(word); // so the newest is last
      kept.set(word, { at: now, answer });
      while (kept.size > max) kept.delete(kept.keys().next().value!);
    },
    recall(word: string, now: number): T | null {
      const hit = kept.get(word);
      if (hit && now - hit.at >= keepMs) kept.delete(word);
      return hit && now - hit.at < keepMs ? hit.answer : null;
    },
  };
}

type Dated = { slug: string; name: string; startAt: number; endAt: number | null };

/** Over: past its end time, or with none, a day after it started. */
export function tournamentOver(t: Dated, nowSec: number): boolean {
  return (t.endAt ?? t.startAt + 86400) <= nowSec;
}

/**
 * The tournaments whose names fit what was typed, each once: running and coming ones first (soonest
 * first), then finished ones (newest first), at most `max`.
 */
export function tournamentHits<T extends Dated>(q: string, lists: T[][], nowSec: number, max: number): T[] {
  const seen = new Set<string>();
  const fits = lists.flat().filter((t) => nameMatches(t.name, q) && !seen.has(t.slug) && !!seen.add(t.slug));
  const ahead = fits.filter((t) => !tournamentOver(t, nowSec)).sort((a, b) => a.startAt - b.startAt);
  const over = fits.filter((t) => tournamentOver(t, nowSec)).sort((a, b) => b.startAt - a.startAt);
  return [...ahead, ...over].slice(0, max);
}
