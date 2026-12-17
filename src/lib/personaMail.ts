// Email text for the assistant (docs/persona/): reading the plain text out of a Gmail message, and building a
// reply in the raw form Gmail's API sends. No network, so it's unit-tested (tests/unit/personaRules.test.ts).

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };

const fromB64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");

function find(part: Part, type: string): string | null {
  if (part.mimeType === type && part.body?.data) return fromB64url(part.body.data);
  for (const p of part.parts ?? []) {
    const hit = find(p, type);
    if (hit) return hit;
  }
  return null;
}

const htmlToText = (html: string) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');

/** The message's own words: plain text (or HTML made plain), without the quoted earlier messages. Up to 8,000 characters. */
export function plainEmailText(payload: Part): string {
  const text = find(payload, "text/plain") ?? htmlToText(find(payload, "text/html") ?? "");
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const cut = lines.findIndex((l, i) => /^On .{5,200} wrote:\s*$/.test(l.trim()) || (/^>/.test(l) && lines.slice(i).every((x) => !x.trim() || /^>/.test(x))));
  return (cut > 0 ? lines.slice(0, cut) : lines).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 8000);
}

const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

/** A plain-text email in Gmail's "raw" form (base64url). Replies keep the thread with In-Reply-To and References. */
export function buildEmail(m: { from: string; to: string; subject: string; body: string; inReplyTo?: string | null; references?: string | null }): string {
  const subject = oneLine(m.subject);
  const headers = [
    `From: ${oneLine(m.from)}`,
    `To: ${oneLine(m.to)}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  if (m.inReplyTo) {
    headers.push(`In-Reply-To: ${oneLine(m.inReplyTo)}`);
    headers.push(`References: ${oneLine([m.references, m.inReplyTo].filter(Boolean).join(" "))}`);
  }
  const body = Buffer.from(m.body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  return Buffer.from(`${headers.join("\r\n")}\r\n\r\n${body}`, "utf8").toString("base64url");
}

/** "Re: " once, never "Re: Re: ". */
export const replySubject = (s: string) => (/^\s*re:/i.test(s) ? s.trim() : `Re: ${s.trim() || "your message to Smashy"}`);

/** Whether a help-form contact is an email address Smashy can write to. */
export const isEmail = (s: string | null | undefined) => /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(String(s ?? "").trim());
