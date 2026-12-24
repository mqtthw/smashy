import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bearerMatches,
  blueskyLinkFacets,
  checkOpen,
  draftCard,
  escalationPost,
  isApprovedEvent,
  linkCard,
  mayAutoSend,
  onlyKnownLinks,
  parseApprovedEvents,
  parseButton,
  parseTweetLink,
  postLikeness,
  repeatOf,
  SHOWCASE_VIDEOS,
  showcaseVideo,
  redditSubmitUrl,
  signOpen,
  socialTooLong,
  xLength,
  texasDay,
  tweetTextFromEmbed,
  xComposeUrl,
  xReplyUrl,
  type AutoQuestion,
  AUTO_SEND_FROM,
  SOCIAL_CATEGORIES,
  type Platform,
} from "@/lib/personaRules";
import { sharePage } from "@/lib/personaShare";
import { buildEmail, isEmail, plainEmailText, replySubject } from "@/lib/personaMail";

const q = (over: Partial<AutoQuestion>): AutoQuestion => ({
  today: "2027-01-10",
  autoSendFrom: "2027-01-04",
  paused: false,
  target: "gmail_reply",
  category: "howto",
  platforms: [],
  ...over,
});

describe("mayAutoSend", () => {
  it("never sends on its own before 4 January 2027", () => {
    expect(mayAutoSend(q({ today: "2026-12-07" }))).toBe(false);
    expect(mayAutoSend(q({ today: "2027-01-03" }))).toBe(false);
    expect(mayAutoSend(q({ today: "2027-01-04" }))).toBe(true);
  });
  it("can't be moved earlier by the settings row", () => {
    expect(mayAutoSend(q({ today: "2026-12-20", autoSendFrom: "2026-12-01" }))).toBe(false);
  });
  it("can be moved later by the settings row", () => {
    expect(mayAutoSend(q({ today: "2027-01-10", autoSendFrom: "2027-02-01" }))).toBe(false);
  });
  it("never sends while paused", () => {
    expect(mayAutoSend(q({ paused: true }))).toBe(false);
  });
  it("allows only how-to and bug intake replies", () => {
    expect(mayAutoSend(q({ category: "bug_intake", target: "discord_reply" }))).toBe(true);
    for (const category of ["feature_request", "account", "holding", "other"]) expect(mayAutoSend(q({ category }))).toBe(false);
  });
  it("allows clips, tips and shoutouts on Bluesky only", () => {
    expect(mayAutoSend(q({ target: "social", category: "clip", platforms: ["bluesky"] }))).toBe(true);
    expect(mayAutoSend(q({ target: "social", category: "clip", platforms: ["bluesky", "x"] }))).toBe(false);
    expect(mayAutoSend(q({ target: "social", category: "tip", platforms: ["reddit"] }))).toBe(false);
    expect(mayAutoSend(q({ target: "social", category: "announcement", platforms: ["bluesky"] }))).toBe(false);
    expect(mayAutoSend(q({ target: "social", category: "milestone", platforms: ["bluesky"] }))).toBe(false);
  });
  it("allows event shoutouts only for approved events", () => {
    const base = { target: "social" as const, category: "event_shoutout", platforms: ["bluesky" as const] };
    expect(mayAutoSend(q(base))).toBe(false);
    expect(mayAutoSend(q({ ...base, eventApproved: true }))).toBe(true);
  });
});

describe("texasDay", () => {
  it("uses Texas time, not UTC", () => {
    expect(texasDay(new Date("2027-01-04T03:00:00Z"))).toBe("2027-01-03");
    expect(texasDay(new Date("2027-01-04T07:00:00Z"))).toBe("2027-01-04");
  });
});

describe("approved events", () => {
  const md = `# Approved events\n\nIntro text.\n\n| Event | Organizer | Link | Date added |\n|---|---|---|---|\n| Smash Sunday | Alex | https://www.start.gg/tournament/smash-sunday/ | 2026-12-05 |\n| Melee at the Library | Sam | | 2026-12-06 |\n`;
  const list = parseApprovedEvents(md);
  it("reads the rows and skips the header", () => {
    expect(list.map((e) => e.name)).toEqual(["Smash Sunday", "Melee at the Library"]);
  });
  it("starts empty", () => {
    expect(parseApprovedEvents("| Event | Organizer | Link | Date added |\n|---|---|---|---|\n")).toEqual([]);
  });
  it("matches by link, forgiving www and slashes", () => {
    expect(isApprovedEvent(list, { link: "https://start.gg/tournament/smash-sunday" })).toBe(true);
    expect(isApprovedEvent(list, { link: "https://start.gg/tournament/other", name: "Smash Sunday" })).toBe(false);
  });
  it("matches by exact name when there's no link", () => {
    expect(isApprovedEvent(list, { name: "melee at the library" })).toBe(true);
    expect(isApprovedEvent(list, { name: "Melee at the" })).toBe(false);
  });
});

describe("escalationPost", () => {
  it("has the agreed four lines and keeps them to one line each", () => {
    const text = escalationPost({ source: "gmail", link: "https://mail.google.com/x", summary: "Asks to\ndelete account", reason: "Account deletion" });
    expect(text.split("\n")).toEqual([
      "**Source:** Gmail",
      "**Link:** <https://mail.google.com/x>",
      "**Summary:** Asks to delete account",
      "**Why escalated:** Account deletion",
    ]);
  });
});

describe("compose links", () => {
  it("fills in X and Reddit", () => {
    expect(xComposeUrl("Hi & bye")).toBe("https://x.com/intent/post?text=Hi%20%26%20bye");
    expect(redditSubmitUrl("r/SSBM", "A title", "Body")).toBe("https://www.reddit.com/r/SSBM/submit?type=TEXT&title=A%20title&text=Body");
  });
  it("signs open links so they can't be guessed", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const sig = signOpen(id, "x", "s".repeat(40));
    expect(checkOpen(id, "x", sig, "s".repeat(40))).toBe(true);
    expect(checkOpen(id, "reddit", sig, "s".repeat(40))).toBe(false);
    expect(checkOpen(id, "x", sig, "t".repeat(40))).toBe(false);
    expect(checkOpen(id, "x", "", "s".repeat(40))).toBe(false);
  });
});

describe("blueskyLinkFacets", () => {
  it("marks full and bare links by byte position, not handles", () => {
    const text = "🔥 New: smashy.gg/new and https://slippi.gg/netplay. Ask @smashy.gg";
    const facets = blueskyLinkFacets(text);
    expect(facets.map((f) => f.features[0].uri)).toEqual(["https://smashy.gg/new", "https://slippi.gg/netplay"]);
    const bytes = Buffer.from(text, "utf8");
    expect(bytes.subarray(facets[0].index.byteStart, facets[0].index.byteEnd).toString()).toBe("smashy.gg/new");
    expect(bytes.subarray(facets[1].index.byteStart, facets[1].index.byteEnd).toString()).toBe("https://slippi.gg/netplay");
  });
});

describe("socialTooLong", () => {
  it("checks X's and Bluesky's limits", () => {
    expect(socialTooLong("a".repeat(280), ["x"])).toBeNull();
    expect(socialTooLong("a".repeat(281), ["x"])).toMatch(/280/);
    expect(socialTooLong("a".repeat(300), ["bluesky"])).toBeNull();
    expect(socialTooLong("a".repeat(301), ["bluesky"])).toMatch(/300/);
  });

  it("counts the way X does: links 23, emoji and Japanese 2", () => {
    expect(xLength("Hello, world")).toBe(12);
    expect(xLength("ラーメン")).toBe(8);
    expect(xLength("🔥")).toBe(2);
    expect(xLength("👍🏽")).toBe(2); // one emoji with a skin tone
    expect(xLength("“quoted” — done…")).toBe(17); // curly quotes and dashes are 1; X counts … as 2
    expect(xLength("See https://smashy.gg/events/some-very-long-tournament-name-here-2026.")).toBe(4 + 23 + 1);
    expect(xLength("smashy.gg/new and @smashy.gg")).toBe(23 + 5 + 10);
    // 140 Japanese letters pass a plain count of 280 but are 280 on X; 141 is too long.
    expect(socialTooLong("ス".repeat(140), ["x"])).toBeNull();
    expect(socialTooLong("ス".repeat(141), ["x"])).toMatch(/282/);
    expect(socialTooLong("ス".repeat(141), ["bluesky"])).toBeNull();
    // A long link counts 23 on X, so this fits though it's over 280 letters.
    expect(socialTooLong(`${"a".repeat(250)} https://smashy.gg/${"b".repeat(60)}`, ["x"])).toBeNull();
  });
});

describe("fresh posts (round 1597)", () => {
  const first = "Look up any player's results and recent sets on Smashy, no account needed. Search a tag, get their brackets, placements and head-to-heads.\nsmashy.gg/search";
  it("catches the same post with a few words changed", () => {
    const again = "Look up any player's results and recent sets on Smashy, no account needed. Search a tag, see their brackets, placements and sets. smashy.gg/search";
    expect(postLikeness(first, again)).toBeGreaterThan(0.6);
    expect(repeatOf(again, [{ body: "Clip of the week" }, { body: first }])).toEqual({ body: first });
  });
  it("lets a different post about the same page through", () => {
    const fresh = "Who beat who last weekend? Type two tags and Smashy shows every set they've played against each other. smashy.gg/search";
    expect(postLikeness(first, fresh)).toBeLessThan(0.6);
    expect(repeatOf(fresh, [{ body: first }])).toBeNull();
  });
  it("links, hashtags and very short posts don't make a match", () => {
    expect(postLikeness("smashy.gg/arcade #SSBM", "smashy.gg/arcade #SSBM")).toBe(0);
    expect(repeatOf("Clip of the week 🔥 A by B. smashy.gg/reels/1", [{ body: "Clip of the week 🔥 C by D. smashy.gg/reels/2" }])).toBeNull();
  });
  it("knows its videos", () => {
    expect(showcaseVideo("parry")?.page).toBe("smashy.gg/arcade/parry");
    expect(showcaseVideo("nope")).toBeNull();
    expect(new Set(SHOWCASE_VIDEOS.map((v) => v.slug)).size).toBe(SHOWCASE_VIDEOS.length);
    // (The public copy leaves the videos out, like the game outlines.)
    if (existsSync("public/social")) for (const v of SHOWCASE_VIDEOS) expect(existsSync(`public/social/${v.slug}.mp4`), v.slug).toBe(true);
  });
});

describe("the queue of ready posts (docs/persona/queue.json)", () => {
  type Queued = { date: string; category: string; platforms: Platform[]; body: string; video?: string; auto?: boolean };
  const queue = JSON.parse(readFileSync("docs/persona/queue.json", "utf8")) as Queued[];
  it("has one post a day, in order, and none on the days written from live data", () => {
    const dates = queue.map((q) => q.date);
    expect(dates).toEqual([...new Set(dates)].sort());
    for (const d of dates) expect([1, 3], d).not.toContain(new Date(`${d}T12:00:00Z`).getUTCDay());
  });
  it("every post would be accepted by the site", () => {
    for (const q of queue) {
      expect(SOCIAL_CATEGORIES as readonly string[], q.date).toContain(q.category);
      expect(socialTooLong(q.body, q.platforms), q.date).toBeNull();
      expect(onlyKnownLinks(q.body), q.date).toBe(true);
      if (q.video) expect(showcaseVideo(q.video), q.date).not.toBeNull();
    }
  });
  it("no two are alike, and every link is a page that exists", () => {
    queue.forEach((q, i) => expect(repeatOf(q.body, queue.slice(0, i)), q.date).toBeNull());
    for (const q of queue) for (const m of q.body.matchAll(/smashy\.gg\/([a-z/-]+)/g)) expect(existsSync(`src/app/${m[1]}/page.tsx`), m[0]).toBe(true);
  });
  it("news about Smashy fits too, and waits for its round", () => {
    const news = JSON.parse(readFileSync("docs/persona/news.json", "utf8")) as (Queued & { id: string; round: number | null; from: string; until: string })[];
    expect(new Set(news.map((n) => n.id)).size).toBe(news.length);
    for (const n of news) {
      expect(n.round === null || Number.isInteger(n.round), n.id).toBe(true);
      expect(n.from <= n.until, n.id).toBe(true);
      expect(SOCIAL_CATEGORIES as readonly string[], n.id).toContain(n.category);
      expect(socialTooLong(n.body, n.platforms), n.id).toBeNull();
      expect(onlyKnownLinks(n.body), n.id).toBe(true);
      expect(n.auto, n.id).toBeUndefined();
      if (n.video) expect(showcaseVideo(n.video), n.id).not.toBeNull();
    }
  });
  it("only sends by itself what was agreed: Bluesky tips from 4 January", () => {
    for (const q of queue.filter((p) => p.auto))
      expect(mayAutoSend({ today: q.date, autoSendFrom: AUTO_SEND_FROM, paused: false, target: "social", category: q.category, platforms: q.platforms }), q.date).toBe(true);
  });
});

describe("pictures under posts (round 1635)", () => {
  it("a Smashy link gets its page's card, with a picture that exists", () => {
    expect(linkCard("Five tries.\nsmashy.gg/arcade/major")).toMatchObject({ uri: "https://smashy.gg/arcade/major", title: "Guess the major", picture: "outlines/melee/cards/major.jpg" });
    expect(linkCard("In plain English:\nsmashy.gg/glossary?ref=xmas")).toMatchObject({ uri: "https://smashy.gg/glossary?ref=xmas", picture: "social/smashy.jpg" });
    expect(linkCard("smashy.gg/newthing")?.title).toBe("Smashy");
  });
  it("no Smashy link, no card", () => {
    expect(linkCard("Who taught you Smash?")).toBeNull();
    expect(linkCard("github.com/x and https://smashy.gg.evil.com/a")).toBeNull();
  });
  it("the page that shares to X can't be broken by the words in the post", () => {
    const html = sharePage({ body: '</script><img src=x onerror="a()">', xUrl: xComposeUrl("a & b"), video: "/social/parry.mp4", name: "smashy-parry.mp4" });
    expect(html).not.toContain("<img");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain('src="/social/parry.mp4"');
  });
});

describe("draft cards", () => {
  it("a post with a video shows where to get it", () => {
    const card = draftCard({ id: "00000000-0000-4000-8000-000000000003", target: "social", platforms: ["bluesky", "x"], category: "announcement", subject: null, body: "Can you parry this?", status: "pending", meta: { video: "parry", videoUrl: "https://smashy.gg/social/parry.mp4" } }, () => "");
    expect(JSON.stringify(card.embeds)).toContain("https://smashy.gg/social/parry.mp4");
  });
  const base = { id: "00000000-0000-4000-8000-000000000002", target: "social" as const, platforms: ["bluesky" as const, "x" as const], category: "clip", subject: null, body: "Clip of the week", meta: {} };
  const ids = (c: { components: object[] }) => JSON.stringify(c.components);
  it("waiting drafts get Approve, Edit and Reject", () => {
    const card = draftCard({ ...base, status: "pending" }, () => "https://smashy.gg/o");
    expect(ids(card)).toContain("persona:approve:");
    expect(ids(card)).toContain("persona:edit:");
    expect(ids(card)).toContain("persona:reject:");
    expect(card.allowed_mentions).toEqual({ parse: [] });
  });
  it("approved X drafts get the open-to-post link and no Approve", () => {
    const card = draftCard({ ...base, status: "sent" }, () => "https://smashy.gg/o");
    expect(ids(card)).toContain("Open X to post");
    expect(ids(card)).toContain("persona:posted:");
    expect(ids(card)).not.toContain("persona:approve:");
  });
  it("decided drafts have no buttons", () => {
    expect(draftCard({ ...base, platforms: ["bluesky"], status: "rejected" }, () => "").components).toEqual([]);
  });
  it("reads button ids", () => {
    expect(parseButton("persona:approve:00000000-0000-4000-8000-000000000002")).toEqual({ action: "approve", id: "00000000-0000-4000-8000-000000000002" });
    expect(parseButton("persona:approve:nope")).toBeNull();
    expect(parseButton("other:approve:00000000-0000-4000-8000-000000000002")).toBeNull();
  });
});

describe("email", () => {
  const b64 = (s: string) => Buffer.from(s).toString("base64url");
  it("reads plain text and drops the quoted earlier message", () => {
    const payload = { mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("Hi, I can't sign in.\n\nOn Mon, 7 Dec 2026, Smashy <x@y.z> wrote:\n> Hello") } }] };
    expect(plainEmailText(payload)).toBe("Hi, I can't sign in.");
  });
  it("falls back to HTML made plain", () => {
    expect(plainEmailText({ mimeType: "text/html", body: { data: b64("<p>Hello &amp; thanks</p><script>x</script>") } })).toBe("Hello & thanks");
  });
  it("builds a reply that stays in the thread", () => {
    const raw = buildEmail({ from: "Smashy <smashy.help@gmail.com>", to: "a@b.co", subject: "Re: Héllo", body: "Thanks!", inReplyTo: "<m1@x>", references: "<m0@x>" });
    const text = Buffer.from(raw, "base64url").toString("utf8");
    expect(text).toContain("In-Reply-To: <m1@x>");
    expect(text).toContain("References: <m0@x> <m1@x>");
    expect(text).toContain("Subject: =?UTF-8?B?");
    expect(text).not.toMatch(/To: a@b\.co\r?\n.*Bcc/);
  });
  it("keeps header injection out", () => {
    const text = Buffer.from(buildEmail({ from: "S <s@x.y>", to: "a@b.co\r\nBcc: evil@x.y", subject: "Hi", body: "x" }), "base64url").toString("utf8");
    expect(text).not.toMatch(/\r\nBcc:/);
  });
  it("adds Re: once", () => {
    expect(replySubject("Help")).toBe("Re: Help");
    expect(replySubject("RE: Help")).toBe("RE: Help");
    expect(replySubject("")).toBe("Re: your message to Smashy");
  });
  it("knows an email address from a Reddit name", () => {
    expect(isEmail("someone@example.com")).toBe(true);
    expect(isEmail("u/someone")).toBe(false);
    expect(isEmail(null)).toBe(false);
  });
});

describe("onlyKnownLinks", () => {
  it("lets known sites through", () => {
    expect(onlyKnownLinks("See smashy.gg/new and https://slippi.gg/netplay, or https://discord.gg/p4MnPTNAbt")).toBe(true);
    expect(onlyKnownLinks("Smashy (smashy.gg's assistant). Email smashy.help@gmail.com")).toBe(true);
    expect(onlyKnownLinks("No links at all. Try L-canceling, e.g. on Fox.")).toBe(true);
  });
  it("stops anything else", () => {
    expect(onlyKnownLinks("Download it at evil-roms.com")).toBe(false);
    expect(onlyKnownLinks("https://smashy.gg.evil.net/x")).toBe(false);
    expect(onlyKnownLinks("go to bit.ly/abc")).toBe(false);
  });
  it("judges a full link by the site a browser would open", () => {
    expect(onlyKnownLinks("Log in at https://smashy.gg@evil.com/login")).toBe(false);
    expect(onlyKnownLinks("Log in at http://user:pw@evil.com")).toBe(false);
    expect(onlyKnownLinks("Get it at http://203.0.113.9/rom.zip")).toBe(false);
    expect(onlyKnownLinks("Open https://SMASHY.GG/new.")).toBe(true);
    expect(onlyKnownLinks("(see https://start.gg/tournament/genesis-x)")).toBe(true);
    expect(onlyKnownLinks("Try https://www.smashy.gg!")).toBe(true);
  });
});

describe("bearerMatches", () => {
  const secret = "k".repeat(40);
  it("lets in only the exact Bearer secret", () => {
    expect(bearerMatches(`Bearer ${secret}`, secret)).toBe(true);
    expect(bearerMatches(`Bearer ${secret}x`, secret)).toBe(false);
    expect(bearerMatches(`bearer ${secret}`, secret)).toBe(false);
    expect(bearerMatches(secret, secret)).toBe(false);
    expect(bearerMatches(null, secret)).toBe(false);
    expect(bearerMatches("", secret)).toBe(false);
  });
  it("refuses everyone when the secret is missing or short", () => {
    expect(bearerMatches("Bearer ", "")).toBe(false);
    expect(bearerMatches("Bearer ", undefined)).toBe(false);
    expect(bearerMatches("Bearer short", "short")).toBe(false);
  });
});

describe("replies to tweets", () => {
  it("reads tweet links from x.com, twitter.com and phones, and nothing else", () => {
    const want = { handle: "nobiessbm", id: "2128899759830442206", url: "https://x.com/nobiessbm/status/2128899759830442206" };
    expect(parseTweetLink("https://x.com/nobiessbm/status/2128899759830442206")).toEqual(want);
    expect(parseTweetLink(" https://mobile.twitter.com/nobiessbm/status/2128899759830442206?s=20 ")).toEqual(want);
    expect(parseTweetLink("https://www.x.com/nobiessbm/status/2128899759830442206/photo/1")).toEqual(want);
    expect(parseTweetLink("https://x.com/nobiessbm")).toBeNull();
    expect(parseTweetLink("https://evil.com/nobiessbm/status/2128899759830442206")).toBeNull();
    expect(parseTweetLink("https://x.com.evil.com/a/status/2128899759830442206")).toBeNull();
    expect(parseTweetLink("javascript:alert(1)")).toBeNull();
    expect(parseTweetLink("not a link")).toBeNull();
  });
  it("takes the tweet's text out of X's embed", () => {
    const html =
      '<blockquote class="twitter-tweet" data-dnt="true"><p lang="en" dir="ltr">Where do I learn &amp; <a href="https://t.co/x">wavedash</a>?<br>It&#39;s hard &lt;3</p>&mdash; nobie (@nobiessbm) <a href="https://x.com/nobiessbm/status/1">December 4, 2026</a></blockquote>';
    expect(tweetTextFromEmbed(html)).toBe("Where do I learn & wavedash?\nIt's hard <3");
    expect(tweetTextFromEmbed("<blockquote></blockquote>")).toBeNull();
  });
  it("opens X's reply box with the reply filled in", () => {
    expect(xReplyUrl("123", "Hi & bye")).toBe("https://x.com/intent/post?in_reply_to=123&text=Hi%20%26%20bye");
  });
  it("never sends a reply on X on its own", () => {
    expect(mayAutoSend(q({ target: "x_reply", category: "howto" }))).toBe(false);
  });
  it("approved X replies get Open X to reply", () => {
    const card = draftCard(
      { id: "00000000-0000-4000-8000-000000000003", target: "x_reply", platforms: ["x"], category: "howto", subject: null, body: "Try smashy.gg/new", status: "sent", meta: { to: "@nobiessbm on X", source: "x" } },
      () => "https://smashy.gg/o",
    );
    expect(JSON.stringify(card.components)).toContain("Open X to reply");
    expect(JSON.stringify(card.embeds)).toContain("Reply on X");
  });
  it("escalations name X as the source", () => {
    expect(escalationPost({ source: "x", link: "https://x.com/a/status/1", summary: "s", reason: "r" })).toContain("**Source:** X");
  });
});
