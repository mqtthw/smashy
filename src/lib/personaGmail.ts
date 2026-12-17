import "server-only";
// smashy.help@gmail.com for the assistant (docs/persona/): reading new mail, replying in the same thread, writing
// to a help-form sender, and adding the "Escalate" label. Gmail's API with an OAuth refresh token for that one
// account (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, all Vercel secrets). Free.
import { plainEmailText, buildEmail } from "@/lib/personaMail";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
export const SUPPORT_ADDRESS = "smashy.help@gmail.com";

export const gmailReady = () =>
  Boolean(process.env.GMAIL_CLIENT_ID?.trim() && process.env.GMAIL_CLIENT_SECRET?.trim() && process.env.GMAIL_REFRESH_TOKEN?.trim());

let access: { token: string; until: number } | null = null;

async function accessToken(fresh = false, timeoutMs = 8000): Promise<string> {
  if (!fresh && access && access.until > Date.now() + 60_000) return access.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.GMAIL_CLIENT_ID?.trim() ?? "",
      client_secret: process.env.GMAIL_CLIENT_SECRET?.trim() ?? "",
      refresh_token: process.env.GMAIL_REFRESH_TOKEN?.trim() ?? "",
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out?.access_token) throw new Error(`Gmail sign-in failed (${res.status}: ${String(out?.error ?? "unknown")})`);
  access = { token: out.access_token, until: Date.now() + Number(out.expires_in ?? 3000) * 1000 };
  return access.token;
}

/**
 * For /assistant status: asks Google for a new sign-in right now (not the remembered one), so a revoked or expired
 * refresh token shows up at once. Short timeout, because Discord wants the answer within 3 seconds.
 */
export async function gmailHealth(): Promise<{ ok: true } | { ok: false; why: string }> {
  if (!gmailReady()) return { ok: false, why: "not set up (the GMAIL_* settings aren't in Vercel)" };
  try {
    const token = await accessToken(true, 1300);
    // A good sign-in isn't enough: Gmail itself can still refuse (round 1233: the Gmail API was switched off in the
    // Google project, and status said "connected" while every read failed). Ask for the mailbox's profile too.
    const res = await fetch(`${API}/profile`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1200) });
    if (!res.ok) {
      const out = await res.json().catch(() => null);
      throw new Error(`Gmail ${res.status}: ${String(out?.error?.message ?? res.statusText)}`);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, why: gmailFailureWhy(e instanceof Error ? e.message : String(e)) };
  }
}

/** Plain words for /assistant status, with the setup step that fixes it (docs/persona/setup.md). */
export function gmailFailureWhy(msg: string): string {
  if (/invalid_grant/.test(msg))
    return "Google refused the sign-in (invalid_grant): the refresh token expired or was revoked. Fix: setup.md Step 3, 3.6–3.9, then replace GMAIL_REFRESH_TOKEN in Vercel";
  if (/has not been used in project|is disabled|SERVICE_DISABLED|accessNotConfigured/i.test(msg))
    return "the Gmail API is switched off in the Google project. Fix: setup.md Step 3.2 (enable the Gmail API in Google Cloud)";
  if (/TimeoutError|aborted/i.test(msg)) return "Google didn't answer in time (try again in a minute)";
  return `${msg.slice(0, 150)}. Steps: setup.md Step 3`;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const out = await res.json().catch(() => null);
    throw new Error(`Gmail ${res.status}: ${String(out?.error?.message ?? res.statusText).slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[]; headers?: { name: string; value: string }[] };
type Message = { id: string; threadId: string; internalDate?: string; labelIds?: string[]; payload?: Part };

export type Mail = {
  id: string;
  threadId: string;
  from: string; // the address
  fromName: string | null;
  subject: string;
  body: string;
  messageId: string | null; // the email's own Message-ID header, for replies
  references: string | null;
  receivedAt: string;
};

/** Ids of messages in the inbox from the last three days, not sent by Smashy itself. */
export async function recentMessageIds(): Promise<string[]> {
  const q = encodeURIComponent("in:inbox -from:me newer_than:3d");
  const out = await call<{ messages?: { id: string }[] }>("GET", `/messages?q=${q}&maxResults=25`);
  return (out.messages ?? []).map((m) => m.id);
}

export async function readMail(id: string): Promise<Mail> {
  const m = await call<Message>("GET", `/messages/${id}?format=full`);
  const headers = new Map((m.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]));
  const fromRaw = headers.get("from") ?? "";
  const addr = /<([^>]+)>/.exec(fromRaw)?.[1] ?? fromRaw.trim();
  const name = /^\s*"?([^"<]+?)"?\s*</.exec(fromRaw)?.[1]?.trim() ?? null;
  return {
    id: m.id,
    threadId: m.threadId,
    from: addr.toLowerCase(),
    fromName: name,
    subject: headers.get("subject") ?? "",
    body: plainEmailText(m.payload ?? {}),
    messageId: headers.get("message-id") ?? null,
    references: headers.get("references") ?? null,
    receivedAt: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : new Date().toISOString(),
  };
}

/** Opens the thread in Gmail, signed in as the support account. */
export const threadLink = (threadId: string) => `https://mail.google.com/mail/?authuser=${SUPPORT_ADDRESS}#all/${threadId}`;

export async function sendMail(m: { to: string; subject: string; body: string; threadId?: string; inReplyTo?: string | null; references?: string | null }): Promise<{ id: string; threadId: string }> {
  const raw = buildEmail({ from: `Smashy <${SUPPORT_ADDRESS}>`, ...m });
  return call<{ id: string; threadId: string }>("POST", "/messages/send", m.threadId ? { raw, threadId: m.threadId } : { raw });
}

let escalateLabel: string | null = null;

/** Adds the "Escalate" label to a thread (making the label first if it isn't there). */
export async function labelEscalate(threadId: string): Promise<void> {
  if (!escalateLabel) {
    const { labels } = await call<{ labels: { id: string; name: string }[] }>("GET", "/labels");
    escalateLabel = labels.find((l) => l.name === "Escalate")?.id ?? null;
    if (!escalateLabel) escalateLabel = (await call<{ id: string }>("POST", "/labels", { name: "Escalate", labelListVisibility: "labelShow", messageListVisibility: "show" })).id;
  }
  await call("POST", `/threads/${threadId}/modify`, { addLabelIds: [escalateLabel] });
}
