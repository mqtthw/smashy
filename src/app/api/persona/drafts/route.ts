// Where the hourly Claude task hands in what it wrote (docs/persona/runner.md): a reply, an escalation, a social
// post, or "ignore". lib/persona.ts decides whether it waits for Matthew in #smashy-drafts (everything until
// 4 January 2027) or may go out on its own. Only callers with the assistant's secret get in.
import { connection } from "next/server";
import { PersonaError, personaAuthorized, submit, type Submission } from "@/lib/persona";

export const maxDuration = 180; // a post that goes out on its own may wait for Bluesky to take its video

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v : null);

/** Checks the shape of what was sent; anything odd is refused with a reason the task can read. */
function read(b: Record<string, unknown>): Submission | string {
  const inboxId = str(b.inboxId, 36);
  const note = str(b.note, 500) ?? undefined;
  const auto = b.auto === true;
  switch (b.action) {
    case "ignore":
      return inboxId ? { action: "ignore", inboxId, reason: str(b.reason, 300) ?? undefined } : "inboxId is required";
    case "reply": {
      const category = str(b.category, 40);
      const body = str(b.body, 4000);
      return inboxId && category && body ? { action: "reply", inboxId, category, body, note, auto } : "reply needs inboxId, category and body";
    }
    case "escalate": {
      const summary = str(b.summary, 300);
      const reason = str(b.reason, 200);
      return inboxId && summary && reason ? { action: "escalate", inboxId, summary, reason, holdingReply: str(b.holdingReply, 4000) ?? undefined } : "escalate needs inboxId, summary and reason";
    }
    case "social": {
      const category = str(b.category, 40);
      const body = str(b.body, 4000);
      const platforms = Array.isArray(b.platforms) ? b.platforms.filter((p): p is "bluesky" | "x" | "reddit" => p === "bluesky" || p === "x" || p === "reddit") : [];
      const r = (b.reddit ?? {}) as Record<string, unknown>;
      const e = (b.event ?? {}) as Record<string, unknown>;
      const reddit = str(r.subreddit, 40) && str(r.title, 300) ? { subreddit: String(r.subreddit), title: String(r.title) } : undefined;
      const event = str(e.name, 200) ? { name: String(e.name), link: str(e.link, 500) ?? undefined } : undefined;
      return category && body && platforms.length ? { action: "social", category, body, platforms, note, auto, reddit, event, video: str(b.video, 40) ?? undefined } : "social needs category, body and platforms";
    }
    default:
      return "action must be ignore, reply, escalate or social";
  }
}

export async function POST(request: Request) {
  // The secret is checked before anything else runs, even before the body is read.
  if (!personaAuthorized(request)) return new Response("Not allowed", { status: 401 });
  await connection();
  const text = await request.text();
  if (text.length > 20_000) return Response.json({ error: "Too big" }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Not JSON" }, { status: 400 });
  }
  const s = read(body);
  if (typeof s === "string") return Response.json({ error: s }, { status: 400 });
  try {
    return Response.json({ ok: true, ...(await submit(s)) });
  } catch (e) {
    if (e instanceof PersonaError) return Response.json({ error: e.message }, { status: 400 });
    console.error("persona: submit failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "Something went wrong on smashy.gg" }, { status: 500 });
  }
}
