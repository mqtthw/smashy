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
