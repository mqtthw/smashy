// The plain rules of Smashy, the automated assistant (docs/persona/): what it may send on its own and when, the
// escalation post's shape, the Discord draft card, links that open X or Reddit with a post filled in, and
// Bluesky's link markup. No database or network here, so all of it is unit-tested (tests/unit/personaRules.test.ts).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Until this day (Texas time) every message is a draft for Matthew (system-prompt.md, Matthew 2026-12-04). */
export const AUTO_SEND_FROM = "2027-01-04";

export type DraftTarget = "gmail_reply" | "email" | "discord_reply" | "social" | "x_reply" | "bluesky_reply";
export type Platform = "bluesky" | "x" | "reddit";
export type DraftStatus = "pending" | "approved" | "rejected" | "sent" | "partly_sent" | "failed" | "held";

/** Support replies Smashy may send on its own from AUTO_SEND_FROM: how-to answers and bug-report intake. */
export const SUPPORT_AUTO = ["howto", "bug_intake"] as const;
/** Social posts it may make on its own from AUTO_SEND_FROM. Event shoutouts only for approved events. */
export const SOCIAL_AUTO = ["clip", "tip", "shoutout", "event_shoutout"] as const;
/** Platforms Smashy can post to itself. X and Reddit are always one tap by Matthew (no free API). */
export const AUTO_PLATFORMS: readonly Platform[] = ["bluesky"];

export const SUPPORT_CATEGORIES = ["howto", "bug_intake", "feature_request", "account", "holding", "other"] as const;
export const SOCIAL_CATEGORIES = ["clip", "tip", "shoutout", "event_shoutout", "results", "announcement", "milestone", "engagement", "other"] as const;

/**
 * Whether an Authorization header is "Bearer <secret>". Both sides are hashed first, so the comparison always
 * takes the same time whatever was sent (no length or prefix clues). A missing or short secret refuses everyone.
 */
export function bearerMatches(header: string | null | undefined, secret: string | null | undefined): boolean {
  const s = secret?.trim() ?? "";
  if (s.length < 32) return false;
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(String(header ?? "")), digest(`Bearer ${s}`));
}

/** Today's date in Texas, as YYYY-MM-DD. */
export function texasDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type AutoQuestion = {
  today: string; // YYYY-MM-DD, Texas
  autoSendFrom: string; // YYYY-MM-DD
  paused: boolean;
  target: DraftTarget;
  category: string;
  platforms: readonly Platform[];
  /** For event shoutouts: whether the event is on docs/persona/approved-events.md. */
  eventApproved?: boolean;
};

/** Whether a draft may go out without Matthew's approval. Anything not clearly allowed is a draft. */
export function mayAutoSend(q: AutoQuestion): boolean {
  if (q.paused) return false;
  // A public reply to a stranger (X, or a Bluesky post Smashy found by searching) is always Matthew's tap.
  if (q.target === "x_reply" || q.target === "bluesky_reply") return false;
  const from = q.autoSendFrom > AUTO_SEND_FROM ? q.autoSendFrom : AUTO_SEND_FROM; // never earlier than agreed
  if (q.today < from) return false;
  if (q.target === "social") {
    if (!(SOCIAL_AUTO as readonly string[]).includes(q.category)) return false;
    if (q.category === "event_shoutout" && q.eventApproved !== true) return false;
    return q.platforms.length > 0 && q.platforms.every((p) => AUTO_PLATFORMS.includes(p));
  }
  return (SUPPORT_AUTO as readonly string[]).includes(q.category);
}

/** Sites a message sent on its own may link to. Anything else waits for Matthew (a stranger's email can't steer it). */
const KNOWN_SITES = ["smashy.gg", "slippi.gg", "discord.gg", "apps.apple.com", "play.google.com", "github.com", "start.gg", "parry.gg", "bsky.app", "x.com"];

/** Whether every link in the text goes to a known site. */
export function onlyKnownLinks(text: string): boolean {
  const known = (h: string) => KNOWN_SITES.some((k) => h === k || h.endsWith(`.${k}`));
  // Full links first, judged by the host a browser would open: "https://smashy.gg@evil.com" opens evil.com, and
  // used to pass as an email address; "http://1.2.3.4" has no name to check (round 1248). Unreadable = unknown.
  const linkHosts: string[] = [];
  const rest = text.replace(/[a-z][a-z0-9+.-]*:\/\/[^\s<>"]+/gi, (link) => {
    try {
      linkHosts.push(new URL(link.replace(/[.,!?;:)\]'"]+$/, "")).hostname.toLowerCase());
    } catch {
      linkHosts.push("");
    }
    return " ";
  });
  const withoutEmails = rest.replace(/[^\s@<>()]+@[^\s@<>()]+/g, " ");
  const bareHosts = [...withoutEmails.matchAll(/((?:[a-z0-9-]+\.)+[a-z]{2,})(?![a-z0-9-])/gi)].map((m) => m[1].toLowerCase());
  return [...linkHosts, ...bareHosts].every(known);
}

// ── The approved events list (docs/persona/approved-events.md) ────────────────────────────────────────────

export type ApprovedEvent = { name: string; organizer: string; link: string; added: string };

/** Reads the Markdown table of approved events. Header, separator and empty rows are skipped. */
export function parseApprovedEvents(markdown: string): ApprovedEvent[] {
  const out: ApprovedEvent[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("|")) continue;
    const cells = t.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    if (cells.length < 4) continue;
    if (/^event$/i.test(cells[0]) || /^:?-{2,}/.test(cells[0])) continue;
    const [name, organizer, link, added] = cells;
    if (!name) continue;
    out.push({ name, organizer, link: link.replace(/^<|>$/g, ""), added });
  }
  return out;
}

const normalLink = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[/#?]+$/, "");

/** Whether an event (by its link, or else its exact name) is on the approved list. */
export function isApprovedEvent(list: ApprovedEvent[], event: { link?: string | null; name?: string | null }): boolean {
  const link = event.link ? normalLink(event.link) : "";
  const name = (event.name ?? "").trim().toLowerCase();
  return list.some((e) => (link && e.link && normalLink(e.link) === link) || (!link && name && e.name.trim().toLowerCase() === name));
}

// ── Escalations (playbook.md, "Escalation checklist") ─────────────────────────────────────────────────────

const SOURCE_NAME = { gmail: "Gmail", help_form: "help form", discord: "Discord", x: "X", bluesky: "Bluesky" } as const;
export type InboxSource = keyof typeof SOURCE_NAME;

/** One post in #smashy-escalations, in the agreed shape. Never pings anyone. */
export function escalationPost(e: { source: InboxSource; link: string | null; summary: string; reason: string }): string {
  const one = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
  return [
    `**Source:** ${SOURCE_NAME[e.source]}`,
    `**Link:** ${e.link ? `<${e.link}>` : "(no link: see the help form in Admin)"}`,
    `**Summary:** ${one(e.summary, 300)}`,
    `**Why escalated:** ${one(e.reason, 200)}`,
  ].join("\n");
}

// ── Links that open X or Reddit with the post filled in ───────────────────────────────────────────────────

export const xComposeUrl = (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`;

/** X's reply box for one tweet, with the reply filled in. */
export const xReplyUrl = (tweetId: string, text: string) =>
  `https://x.com/intent/post?in_reply_to=${encodeURIComponent(tweetId)}&text=${encodeURIComponent(text)}`;

// ── Tweets Matthew asks Smashy to answer (/assistant reply) ───────────────────────────────────────────────

/** A tweet link (x.com or twitter.com, phone links too) as its id and author handle; null for anything else. */
export function parseTweetLink(input: string): { id: string; handle: string; url: string } | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www|mobile)\./, "");
  if (host !== "x.com" && host !== "twitter.com") return null;
  const m = /^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})(?:\/|$)/.exec(u.pathname);
  if (!m) return null;
  return { handle: m[1], id: m[2], url: `https://x.com/${m[1]}/status/${m[2]}` };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…" };

/** The tweet's own text from X's embed HTML (the <p> in the blockquote), as plain text. */
export function tweetTextFromEmbed(html: string): string | null {
  const m = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html);
  if (!m) return null;
  const text = m[1]
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
      const k = e.toLowerCase();
      if (ENTITIES[k]) return ENTITIES[k];
      const code = k.startsWith("#x") ? parseInt(k.slice(2), 16) : k.startsWith("#") ? parseInt(k.slice(1), 10) : NaN;
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .trim();
  return text || null;
}

export function redditSubmitUrl(subreddit: string, title: string, text: string): string {
  const sub = subreddit.replace(/^\/?r\//i, "").replace(/[^A-Za-z0-9_]/g, "");
  return `https://www.reddit.com/r/${sub}/submit?type=TEXT&title=${encodeURIComponent(title)}&text=${encodeURIComponent(text)}`;
}

/** A short signature so only links Smashy made can open a draft's compose page (Discord caps link buttons at 512). */
export function signOpen(draftId: string, platform: Platform, secret: string): string {
  return createHmac("sha256", secret).update(`${draftId}:${platform}`).digest("base64url").slice(0, 22);
}

export function checkOpen(draftId: string, platform: Platform, sig: string, secret: string): boolean {
  const want = Buffer.from(signOpen(draftId, platform, secret));
  const got = Buffer.from(String(sig));
  return want.length === got.length && timingSafeEqual(want, got);
}

// ── Bluesky: links must be marked up by byte position, or they show as plain text ─────────────────────────

export type Facet = { index: { byteStart: number; byteEnd: number }; features: { $type: string; uri: string }[] };

/** Full links and bare ones like smashy.gg/new (not handles such as @smashy.gg). */
const LINK_RE = /(https?:\/\/[^\s<>"]+|(?<![@\w.])(?:[a-z0-9-]+\.)+(?:com|gg|org|net|tv)(?:\/[^\s<>"]*)?)/gi;

export function blueskyLinkFacets(text: string): Facet[] {
  const facets: Facet[] = [];
  for (const m of text.matchAll(LINK_RE)) {
    const raw = m[0].replace(/[.,!?)]+$/, "");
    if (!raw) continue;
    const before = Buffer.byteLength(text.slice(0, m.index ?? 0), "utf8");
    const uri = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    facets.push({ index: { byteStart: before, byteEnd: before + Buffer.byteLength(raw, "utf8") }, features: [{ $type: "app.bsky.richtext.facet#link", uri }] });
  }
  return facets;
}

const graphemes = (text: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)].map((g) => g.segment);

/**
 * How long X counts a post (its published counting rules, round 1249): every link is 23 whatever its
 * length; an emoji is 2; Latin, Greek, Cyrillic and most punctuation are 1 per letter; Japanese, Chinese,
 * Korean and other scripts are 2 per letter. Before, X posts were counted 1 per letter, so a post in
 * Japanese or full of emoji passed the 280 check and X refused it, and a post with long links was refused
 * here though X would have taken it.
 */
export function xLength(text: string): number {
  const nfc = text.normalize("NFC");
  let length = 0;
  let rest = "";
  let last = 0;
  for (const m of nfc.matchAll(LINK_RE)) {
    const raw = m[0].replace(/[.,!?)]+$/, "");
    if (!raw) continue;
    const at = m.index ?? 0;
    rest += nfc.slice(last, at);
    last = at + raw.length;
    length += 23;
  }
  rest += nfc.slice(last);
  for (const g of graphemes(rest)) {
    if (/\p{Extended_Pictographic}/u.test(g)) {
      length += 2;
      continue;
    }
    for (const ch of g) {
      const cp = ch.codePointAt(0)!;
      const light = cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247);
      length += light ? 1 : 2;
    }
  }
  return length;
}

/** Bluesky allows 300 characters (graphemes); X 280, counted its own way (`xLength`). Checked before a social draft is accepted. */
export function socialTooLong(text: string, platforms: readonly Platform[]): string | null {
  const x = xLength(text);
  if (platforms.includes("x") && x > 280) return `X allows 280 characters (links count as 23, emoji and Japanese letters as 2); this is ${x}.`;
  const length = graphemes(text).length;
  if (platforms.includes("bluesky") && length > 300) return `Bluesky allows 300 characters; this is ${length}.`;
  return null;
}

// ── Fresh posts, and videos to show (round 1597) ──────────────────────────────────────────────────────────

/**
 * Short videos a social post can go with (Matthew 2026-12-18: "even draft up videos or showcases"). Made by
 * tools/social-clips (record.mjs: a game, vertical; tour.mjs: a page, wide) into public/social; add a line here for
 * each new one. `shows` is also the description read out to people who can't see it. No real players' names in one.
 */
export const SHOWCASE_VIDEOS = [
  { slug: "parry", shows: "The Ultimate parry trainer: four attacks, three parried and one late.", page: "smashy.gg/arcade/parry", game: "ultimate", width: 1080, height: 1920 },
  { slug: "kill", shows: "Does it kill? (Melee): three questions, each answered and then flown.", page: "smashy.gg/arcade/kill", game: "melee", width: 1080, height: 1920 },
  { slug: "new-look", shows: "A click through Smashy's new look: each section's own color and 3D shape, then all purple with a diamond.", page: "smashy.gg/profile", game: null, width: 1920, height: 1080 },
  { slug: "finder", shows: "Typing puff, zss and ddd on Smashy's Characters page, each finding its character.", page: "smashy.gg/games", game: null, width: 1920, height: 1080 },
  { slug: "new-year", shows: "Smashy's home page in its New Year look: a party hat on the logo and confetti.", page: "smashy.gg", game: null, width: 1920, height: 1080 },
  { slug: "glossary", shows: "Looking up edgeguard and neutral in Smashy's glossary, in plain words.", page: "smashy.gg/glossary", game: null, width: 1920, height: 1080 },
  { slug: "host-demo", shows: "Smashy's practice bracket: striking a stage, then the organizer's screen.", page: "smashy.gg/host/demo", game: "melee", width: 1920, height: 1080 },
  { slug: "wobble", shows: "Wobble, a rhythm game in Smashy's Arcade: Popo and Nana keep hitting a held Fox on the beat, up to 300%.", page: "smashy.gg/arcade/wobble", game: "melee", width: 1920, height: 1080 },
  { slug: "powershield", shows: "The power shield trainer in Smashy's Arcade: Falco and Fox fire at Marth, three lasers reflected and one shielded too early.", page: "smashy.gg/arcade/powershield", game: "melee", width: 1920, height: 1080 },
  { slug: "frames", shows: "Smashy's Melee frame data: searching falcon knee, then stepping through its hitboxes a frame at a time.", page: "smashy.gg/frame-data", game: "melee", width: 1920, height: 1080 },
] as const;
export type ShowcaseVideo = (typeof SHOWCASE_VIDEOS)[number];
export const showcaseVideo = (slug: unknown) => SHOWCASE_VIDEOS.find((v) => v.slug === slug) ?? null;
export const showcaseVideoUrl = (slug: string, origin: string) => `${origin}/social/${slug}.mp4`;

/** The first link to a Smashy page in a post, whole: Bluesky shows that page's picture under the post. */
export function smashyLink(text: string): string | null {
  for (const f of blueskyLinkFacets(text)) {
    const uri = f.features[0].uri;
    if (URL.canParse(uri) && new URL(uri).hostname === "smashy.gg") return uri;
  }
  return null;
}

/** What Bluesky shows under a post that links to a Smashy page: [the start of its address, title, line, picture]. First match wins. */
const PAGE_CARDS: readonly (readonly [path: string, title: string, line: string, picture?: string])[] = [
  ["/arcade/major", "Guess the major", "A real top 8 with the tournament's name hidden. Five tries, new every day.", "major"],
  ["/arcade/name", "Who's playing?", "Top players' real Melee games, names hidden.", "name"],
  ["/arcade/di", "DI survival", "Hold the right way. Live at percents that kill.", "di"],
  ["/arcade/l-cancel", "L-cancel trainer", "An aerial falls. Press just before it lands.", "l-cancel"],
  ["/arcade/powershield", "Power shield trainer", "Shield just before it hits. Matched to your screen.", "powershield"],
  ["/arcade/wobble", "Wobble", "One button, 200 presses a minute, up to 300%.", "wobble"],
  ["/arcade/parry", "Parry trainer", "Let go of shield just before the hit.", "parry"],
  ["/arcade/kill", "Does it kill?", "Call it before the launch plays.", "kill"],
  ["/arcade", "Smashy Arcade", "Free Smash games and trainers in your browser.", "arcade"],
  ["/frame-data/crouch-cancel", "Crouch cancel calculator", "From what percent each Melee move knocks down."],
  ["/frame-data", "Melee frame data", "Every move's frames and hitboxes, one frame at a time."],
  ["/rankings", "Player rankings", "Results at majors, by character and by date."],
  ["/seeding", "Seed a bracket", "Paste a start.gg link: entrants in order of rating."],
  ["/glossary", "Smash terms and tech", "What Smash players mean, in plain words."],
  ["/games", "Characters", "Community guides and videos for every fighter."],
  ["/events", "Find a tournament", "Locals and majors, near you and online."],
  ["/new", "New to Smash?", "Where to start, and what a first local is like."],
  ["/history", "Smash history", "Majors year by year, with their top 8s."],
  ["/practice", "Practice", "Pick one thing to work on, and keep track of it."],
  ["/replays", "Replay stats", "Your Melee numbers from your own Slippi replays."],
  ["/host", "Run a bracket", "Try it first with made-up players."],
  ["/reels", "Smashy Reels", "The best Smash clips, credited to who made them."],
];

/** The card for a post's Smashy link, or null when it has none. `picture` is a file inside public/. */
export function linkCard(text: string): { uri: string; title: string; description: string; picture: string } | null {
  const uri = smashyLink(text);
  if (!uri) return null;
  const path = new URL(uri).pathname;
  const hit = PAGE_CARDS.find(([p]) => path === p || path.startsWith(`${p}/`));
  return {
    uri,
    title: hit?.[1] ?? "Smashy",
    description: hit?.[2] ?? "One place for the competitive Smash community.",
    picture: hit?.[3] ? `outlines/melee/cards/${hit[3]}.jpg` : "social/smashy.jpg",
  };
}

/** A post's words for comparing: lower case, no links, hashtags, numbers or punctuation, and no tiny words. */
function postWords(text: string): Set<string> {
  const plain = text.toLowerCase().replace(/https?:\/\/\S+|\b[\w.-]+\.(?:gg|com|app)\S*|#\w+/g, " ").replace(/[^a-z\s']/g, " ");
  return new Set(plain.split(/\s+/).filter((w) => w.length > 3));
}

/** How alike two posts are, 0 to 1: the share of their words they have in common. */
export function postLikeness(a: string, b: string): number {
  const x = postWords(a);
  const y = postWords(b);
  if (x.size < 4 || y.size < 4) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / Math.min(x.size, y.size);
}

/** The earlier post this one repeats, if any (Matthew 2026-12-18: "starting to see repeat tweets"). */
export function repeatOf<T extends { body: string }>(body: string, earlier: readonly T[], limit = 0.6): T | null {
  return earlier.find((e) => postLikeness(body, e.body) >= limit) ?? null;
}

// ── The draft card in #smashy-drafts ──────────────────────────────────────────────────────────────────────

export type CardDraft = {
  id: string;
  target: DraftTarget;
  platforms: Platform[];
  category: string;
  subject: string | null;
  body: string;
  status: DraftStatus;
  meta: { to?: string; source?: InboxSource; link?: string; subreddit?: string; title?: string; note?: string; results?: string[]; video?: string; videoUrl?: string };
  error?: string | null;
  auto?: boolean; // sent on its own (after AUTO_SEND_FROM)
};

const TARGET_NAME: Record<DraftTarget, string> = {
  gmail_reply: "Email reply",
  email: "Email to a help-form sender",
  discord_reply: "Discord reply",
  social: "Social post",
  x_reply: "Reply on X",
  bluesky_reply: "Reply on Bluesky",
};

const STATUS_LINE: Record<DraftStatus, string> = {
  pending: "Waiting for you",
  approved: "Approved: sending…",
  rejected: "Rejected: not sent",
  sent: "Sent ✅",
  partly_sent: "Partly sent ⚠️",
  failed: "Failed ❌",
  held: "Held: Smashy is paused ⏸️",
};

const COLOR: Record<DraftStatus, number> = {
  pending: 0x5865f2, approved: 0xfee75c, rejected: 0x99aab5, sent: 0x57f287, partly_sent: 0xfee75c, failed: 0xed4245, held: 0x99aab5,
};

/** Button ids: "persona:<action>:<draft id>". */
export function parseButton(customId: string): { action: string; id: string } | null {
  const m = /^persona:([a-z]+):([0-9a-f-]{36})$/.exec(customId);
  return m ? { action: m[1], id: m[2] } : null;
}

export function draftCard(d: CardDraft, openUrl: (p: Platform) => string): { content: string; embeds: object[]; components: object[]; allowed_mentions: object } {
  const where = d.target === "social" ? `${TARGET_NAME.social} · ${d.platforms.map((p) => ({ bluesky: "Bluesky", x: "X", reddit: `Reddit${d.meta.subreddit ? ` r/${d.meta.subreddit}` : ""}` })[p]).join(" + ")}` : TARGET_NAME[d.target];
  const fields: { name: string; value: string; inline?: boolean }[] = [{ name: "Type", value: d.category, inline: true }];
  if (d.meta.to) fields.push({ name: "To", value: d.meta.to.slice(0, 200), inline: true });
  if (d.meta.link) fields.push({ name: "Original", value: `[open](${d.meta.link})`, inline: true });
  if (d.meta.title) fields.push({ name: "Reddit title", value: d.meta.title.slice(0, 300) });
  if (d.meta.videoUrl) fields.push({ name: "Video", value: `[Watch it](${d.meta.videoUrl}). Bluesky gets it with the post. On X, "Open X to post" has it ready to share.` });
  if (d.meta.note) fields.push({ name: "Smashy's note", value: d.meta.note.slice(0, 500) });
  if (d.meta.results?.length) fields.push({ name: "Result", value: d.meta.results.join("\n").slice(0, 1000) });
  if (d.error) fields.push({ name: "Problem", value: d.error.slice(0, 500) });
  const embed = {
    title: `${where}${d.subject ? `: ${d.subject}` : ""}`.slice(0, 250),
    description: d.body.slice(0, 4000),
    color: COLOR[d.status],
    fields,
    footer: { text: `${d.auto ? "Sent on its own · " : ""}${STATUS_LINE[d.status]} · draft ${d.id.slice(0, 8)}` },
  };
  const components: object[] = [];
  if (d.status === "pending" || d.status === "held" || d.status === "failed") {
    components.push({
      type: 1,
      components: [
        { type: 2, style: 3, label: d.status === "pending" ? "Approve" : "Try again", custom_id: `persona:approve:${d.id}` },
        { type: 2, style: 2, label: "Edit", custom_id: `persona:edit:${d.id}` },
        { type: 2, style: 4, label: "Reject", custom_id: `persona:reject:${d.id}` },
      ],
    });
  }
  const manual = d.platforms.filter((p) => p === "x" || p === "reddit");
  if ((d.target === "social" || d.target === "x_reply") && manual.length && (d.status === "sent" || d.status === "partly_sent")) {
    const label = (p: Platform) => (d.target === "x_reply" ? "Open X to reply" : p === "x" ? "Open X to post" : "Open Reddit to post");
    components.push({
      type: 1,
      components: [
        ...manual.map((p) => ({ type: 2, style: 5, label: label(p), url: openUrl(p) })),
        { type: 2, style: 2, label: "I posted it", custom_id: `persona:posted:${d.id}` },
      ],
    });
  }
  return { content: "", embeds: [embed], components, allowed_mentions: { parse: [] } };
}

// ── Finding posts to answer (Matthew 2026-12-05: "1 + 2 now") ─────────────────────────────────────────────

/**
 * What smashy.gg searches Bluesky for each hourly run: people new to the games or asking for help, where a
 * pointer to a guide, the glossary or a local bracket is genuinely useful. The hourly task still decides; most
 * finds are ignored.
 */
export const BLUESKY_SEARCHES = [
  "new to melee",
  "getting into melee",
  "melee tips",
  "slippi help",
  "new to smash ultimate",
  "smash ultimate tips",
  "smash locals",
] as const;

/** Never more than this many found posts wait in the inbox at once, so they can't crowd out email. */
export const BLUESKY_INBOX_CAP = 8;
/** Bluesky replies Smashy may draft per Texas day. Few, so @smashy.gg never looks like a reply bot. */
export const BLUESKY_REPLIES_PER_DAY = 5;

export type FoundPost = {
  uri: string; // at://did/app.bsky.feed.post/rkey
  cid: string;
  author: { did: string; handle: string; displayName?: string | null };
  record: { text?: string; createdAt?: string; reply?: { root?: { uri: string; cid: string } } };
  replyCount?: number;
};

/** A post's page on bsky.app. */
export function blueskyPostUrl(handle: string, uri: string): string {
  return `https://bsky.app/profile/${handle}/post/${uri.split("/").pop()}`;
}

/**
 * The posts worth showing the hourly task: not Smashy's own, recent (two days), with some text, at most one per
 * author, and not already in a busy thread (10+ replies). Newest first.
 */
export function pickBlueskyPosts(posts: readonly FoundPost[], ownHandle: string, now: Date): FoundPost[] {
  const since = now.getTime() - 2 * 86_400_000;
  const seen = new Set<string>();
  const authors = new Set<string>();
  return [...posts]
    .filter((p) => {
      if (seen.has(p.uri)) return false;
      seen.add(p.uri);
      const text = (p.record.text ?? "").trim();
      const at = Date.parse(p.record.createdAt ?? "");
      return (
        p.author.handle.toLowerCase() !== ownHandle.toLowerCase() &&
        text.length >= 15 &&
        Number.isFinite(at) &&
        at > since &&
        at <= now.getTime() + 60_000 &&
        (p.replyCount ?? 0) < 10
      );
    })
    .sort((a, b) => Date.parse(b.record.createdAt ?? "") - Date.parse(a.record.createdAt ?? ""))
    .filter((p) => (authors.has(p.author.did) ? false : (authors.add(p.author.did), true)));
}

/**
 * The results of the searches run together (round 1246): the posts of every search that worked, and why the others
 * failed. One busy or slow search no longer throws away the rest; only when every search failed is it an error.
 */
export function settledSearches<T>(results: readonly PromiseSettledResult<T[]>[]): { found: T[]; failed: string[] } {
  const failed = results.flatMap((r) => (r.status === "rejected" ? [r.reason instanceof Error ? r.reason.message : String(r.reason)] : []));
  if (results.length && failed.length === results.length) throw new Error(failed[0]);
  return { found: results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), failed };
}

/**
 * The daily X shortlist: searches of recent tweets Matthew can skim in a minute, picking any worth answering
 * with /assistant reply. Smashy can't read X itself (no free API, and scraping breaks X's rules).
 */
export const X_SHORTLIST = [
  { label: "New to Melee", query: '(melee OR slippi) ("new to" OR "getting into" OR "just started") -filter:links lang:en' },
  { label: "Melee questions", query: '(melee OR ssbm) ("any tips" OR "how do i" OR "can someone explain") lang:en' },
  { label: "Ultimate questions", query: '("smash ultimate" OR ssbu) ("any tips" OR "how do i" OR "new to") lang:en' },
  { label: "Finding locals", query: '(melee OR ssbu OR "smash ultimate") ("any locals" OR "locals near" OR "where do i find") lang:en' },
  { label: "Brackets and results", query: '(melee OR ssbu) ("where can i find" OR "bracket results" OR "who won") lang:en' },
] as const;

export const xSearchUrl = (query: string) => `https://x.com/search?q=${encodeURIComponent(query)}&f=live`;

/** The shortlist is posted once a Texas day, on the first inbox run from 9am. */
export function shortlistDue(now: Date, lastPostedDay: string | null): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 9 && lastPostedDay !== texasDay(now);
}

/** The shortlist message for #smashy-drafts: a line of instructions and one link button per search. */
export function shortlistMessage(): { content: string; components: object[]; allowed_mentions: object } {
  const buttons = X_SHORTLIST.map((s) => ({ type: 2, style: 5, label: s.label, url: xSearchUrl(s.query) }));
  return {
    content:
      "**Today's X shortlist** 🔎 Tap a search, skim the newest tweets, and for any you'd like Smashy to answer use " +
      "`/assistant reply` with the tweet's link. Skip anything that isn't a real question.",
    components: [{ type: 1, components: buttons.slice(0, 5) }],
    allowed_mentions: { parse: [] },
  };
}

// ── Weekend results and upcoming locals for social posts (option 4, Matthew 2026-12-05: "Start 4 now") ──────

/** Events Smashy never names or features in its own posts (memory: Jungle Melee, Matthew's call). */
const NEVER_FEATURE = [/jungle\s*melee/i];
export const neverFeature = (name: string) => NEVER_FEATURE.some((r) => r.test(name));

/** One start.gg tournament as the site keeps it per region (region_events.data.recent / .tournaments). */
export type RegionTournament = {
  id: string;
  name: string;
  slug: string;
  city?: string | null;
  startAt?: number | null; // seconds
  endAt?: number | null; // seconds
  events?: { game?: string | null; name?: string | null; numEntrants?: number | null }[] | null;
};

export type Highlight = { name: string; city: string | null; entrants: number; slug: string };

/** Biggest singles bracket of a game at one tournament (doubles and team events left out); 0 if none. */
function singlesEntrants(t: RegionTournament, game: string): number {
  return Math.max(
    0,
    ...(t.events ?? []).filter((e) => e.game === game && !/doubles|teams?\b|2v2|crew|squad/i.test(e.name ?? "")).map((e) => e.numEntrants ?? 0),
  );
}

/**
 * The biggest tournaments of one game in a window: `when: "ended"` for last week's results (ended in the past 7
 * days), `"starting"` for the coming week's locals (start in the next 7 days). A tournament with no end time
 * counts as ended 12 hours after it started (as the Events page does). Deduplicated (a tournament can show in two
 * regions, or in a region's upcoming and finished lists, saved at different times): the copy with the most
 * entrants wins, so an older copy can't hide it or undercount it (round 1245). At least 8 entrants, never-feature
 * events left out, biggest first.
 */
export function topTournaments(list: readonly RegionTournament[], game: string, when: "ended" | "starting", now: Date, limit = 5): Highlight[] {
  const t0 = now.getTime() / 1000;
  const week = 7 * 86_400;
  const best = new Map<string, Highlight>();
  for (const t of list) {
    if (!t?.id || !t.slug || neverFeature(t.name ?? "")) continue;
    const start = typeof t.startAt === "number" ? t.startAt : null;
    const at = when === "ended" ? (typeof t.endAt === "number" ? t.endAt : start === null ? null : start + 12 * 3600) : start;
    if (at === null) continue;
    if (when === "ended" ? !(at <= t0 && at > t0 - week) : !(at > t0 && at <= t0 + week)) continue;
    const h = { name: t.name, city: t.city ?? null, entrants: singlesEntrants(t, game), slug: t.slug };
    if (h.entrants > (best.get(t.id)?.entrants ?? -1)) best.set(t.id, h);
  }
  return [...best.values()]
    .filter((h) => h.entrants >= 8)
    .sort((a, b) => b.entrants - a.entrants)
    .slice(0, limit);
}
