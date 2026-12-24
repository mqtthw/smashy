// Where a new player came from (round 1602): on a visitor's first page, the browser notes the site that
// linked them here, a campaign word from the link, the page they landed on and whether they're in the store
// app, in one small cookie. When they create an account it is saved once with the account
// (signupSourceServer.ts, migration 20270125960000_signup_sources) and shown as totals in Admin.
// Pure helpers only: used by the browser, the server and tests.

export const SOURCE_COOKIE = "smashy_from";
export const SOURCE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days: people often look around before joining

export type SignupSource = { referrer: string | null; utm: string | null; landing: string | null; app: "ios" | "android" | null };

const OWN_HOSTS = new Set(["smashy.gg", "localhost"]);

/** "https://www.reddit.com/r/smashbros/..." -> "reddit.com"; Smashy's own pages and anything odd -> null. */
export function referrerHost(referrer: string, ownHost = ""): string | null {
  if (!referrer) return null;
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  const own = ownHost.toLowerCase().replace(/^www\./, "");
  if (!host || host === own || OWN_HOSTS.has(host) || host.endsWith(".localhost")) return null;
  if (!/^[a-z0-9.-]{1,100}$/.test(host)) return null;
  return host;
}

/** The campaign word on a link ("?utm_source=discord" or "?ref=discord"), tidied; null when there is none. */
export function campaign(search: string): string | null {
  const q = new URLSearchParams(search);
  const raw = (q.get("utm_source") ?? q.get("ref") ?? "").trim().toLowerCase();
  return /^[a-z0-9._-]{1,60}$/.test(raw) ? raw : null;
}

/** The first page opened, without anything personal: an invite link's code is left out. */
export function landingPath(pathname: string): string | null {
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return null;
  if (pathname.startsWith("/invite/")) return "/invite";
  return pathname.slice(0, 120);
}

export function sourceFromVisit(v: { referrer: string; search: string; pathname: string; host: string; app: string | null }): SignupSource {
  return {
    referrer: referrerHost(v.referrer, v.host),
    utm: campaign(v.search),
    landing: landingPath(v.pathname),
    app: v.app === "ios" || v.app === "android" ? v.app : null,
  };
}

export const encodeSource = (s: SignupSource): string => encodeURIComponent(JSON.stringify([s.referrer, s.utm, s.landing, s.app]));

/** Read the cookie back. Anything that isn't shaped like ours is ignored (a cookie is the browser's word). */
export function decodeSource(value: string | undefined | null): SignupSource | null {
  if (!value || value.length > 600) return null;
  try {
    const a: unknown = JSON.parse(decodeURIComponent(value));
    if (!Array.isArray(a) || a.length !== 4) return null;
    const text = (x: unknown, max: number) => (typeof x === "string" && x.length > 0 && x.length <= max ? x : null);
    const referrer = text(a[0], 100);
    const utm = text(a[1], 60);
    const landing = text(a[2], 120);
    return {
      referrer: referrer && /^[a-z0-9.-]+$/.test(referrer) ? referrer : null,
      utm: utm && /^[a-z0-9._-]+$/.test(utm) ? utm : null,
      landing: landing && landing.startsWith("/") && !landing.startsWith("//") ? landing : null,
      app: a[3] === "ios" || a[3] === "android" ? a[3] : null,
    };
  } catch {
    return null;
  }
}

/** Where on the site a visit landed, without whose page it was: "/events", "/play", "/arcade/kill". */
export function landingArea(pathname: string): string {
  const [first = "", second = ""] = pathname.toLowerCase().split("/").filter(Boolean);
  const area = first === "arcade" && second ? `/arcade/${second}` : `/${first}`;
  return /^\/[a-z0-9/-]{0,60}$/.test(area) ? area : "/";
}

/** What to count for an arrival from outside (round 1639); null for a direct visit, which has nothing to count. */
export function linkVisit(s: SignupSource, pathname: string): { source: string; area: string } | null {
  const source = s.utm ?? s.referrer;
  return source ? { source, area: landingArea(pathname) } : null;
}

/** A link to Smashy inside shared text gets ?ref=shared, so Admin can tell whether sharing brings people. */
export function markShared(text: string): string {
  return text.replace(/https:\/\/smashy\.gg\/[^\s?#]*(\?[^\s#]*)?$/, (url, query?: string) => (/[?&]ref=/.test(query ?? "") ? url : `${url}${query ? "&" : "?"}ref=shared`));
}

/** One plain name for Admin's totals: the campaign word, else the app, else the site, else "Direct or unknown". */
export function sourceLabel(row: { referrer: string | null; utm_source: string | null; app: string | null }): string {
  if (row.utm_source) return row.utm_source;
  if (row.app === "ios") return "iPhone app";
  if (row.app === "android") return "Android app";
  if (row.referrer) return row.referrer;
  return "Direct or unknown";
}

/** Totals by label, biggest first. */
export function sourceTotals(rows: { referrer: string | null; utm_source: string | null; app: string | null }[]): { label: string; n: number }[] {
  const by = new Map<string, number>();
  for (const r of rows) by.set(sourceLabel(r), (by.get(sourceLabel(r)) ?? 0) + 1);
  return [...by].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

export type SourceRow = { label: string; visits: number; accounts: number };

/** Admin's table: each source's visits beside the accounts it brought, most visits first. */
export function sourceTable(visits: { source: string; visits: number }[], accounts: { label: string; n: number }[]): SourceRow[] {
  const by = new Map<string, SourceRow>();
  const row = (label: string) => by.get(label) ?? by.set(label, { label, visits: 0, accounts: 0 }).get(label)!;
  for (const v of visits) row(v.source).visits += v.visits;
  for (const a of accounts) row(a.label).accounts += a.n;
  return [...by.values()].sort((a, b) => b.visits - a.visits || b.accounts - a.accounts || a.label.localeCompare(b.label));
}

/** Visits by the area they landed on, biggest first. */
export function areaTotals(visits: { area: string; visits: number }[]): { area: string; n: number }[] {
  const by = new Map<string, number>();
  for (const v of visits) by.set(v.area, (by.get(v.area) ?? 0) + v.visits);
  return [...by].map(([area, n]) => ({ area, n })).sort((a, b) => b.n - a.n || a.area.localeCompare(b.area));
}
