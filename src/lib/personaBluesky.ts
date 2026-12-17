import "server-only";
// Posting as @smashy.gg on Bluesky for the assistant (docs/persona/). Bluesky's API is free; it signs in with an
// app password (BLUESKY_APP_PASSWORD, a Vercel secret), not the account's real password.
import { type FoundPost, blueskyLinkFacets, blueskyPostUrl } from "@/lib/personaRules";

const PDS = "https://bsky.social/xrpc";
export const BLUESKY_HANDLE = process.env.BLUESKY_HANDLE?.trim() || "smashy.gg";

export const blueskyReady = () => Boolean(process.env.BLUESKY_APP_PASSWORD?.trim());

async function xrpc<T>(method: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(`${PDS}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const out = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Bluesky ${res.status}: ${String(out?.message ?? out?.error ?? res.statusText).slice(0, 200)}`);
  return out as T;
}

type Session = { accessJwt: string; did: string; until: number };
let session: Session | null = null;

/** Signs in with the app password; the sign-in is reused for 20 minutes within one server instance. */
async function signIn(): Promise<Session> {
  if (session && session.until > Date.now()) return session;
  const password = process.env.BLUESKY_APP_PASSWORD?.trim();
  if (!password) throw new Error("BLUESKY_APP_PASSWORD is not set");
  const out = await xrpc<{ accessJwt: string; did: string }>("com.atproto.server.createSession", { identifier: BLUESKY_HANDLE, password });
  session = { ...out, until: Date.now() + 20 * 60_000 };
  return session;
}

type Ref = { uri: string; cid: string };

async function createPost(text: string, reply?: { root: Ref; parent: Ref }): Promise<string> {
  const s = await signIn();
  const facets = blueskyLinkFacets(text);
  const out = await xrpc<{ uri: string }>(
    "com.atproto.repo.createRecord",
    {
      repo: s.did,
      collection: "app.bsky.feed.post",
      record: {
        $type: "app.bsky.feed.post",
        text,
        createdAt: new Date().toISOString(),
        langs: ["en"],
        ...(facets.length ? { facets } : {}),
        ...(reply ? { reply } : {}),
      },
    },
    s.accessJwt,
  );
  return blueskyPostUrl(BLUESKY_HANDLE, out.uri);
}

/** Posts the text and returns the post's address. */
export const postToBluesky = (text: string) => createPost(text);

/** Replies to one post (in its thread) and returns the reply's address. */
export const replyOnBluesky = (text: string, parent: Ref, root: Ref) => createPost(text, { root, parent });

/** Recent posts matching a search (Bluesky's free search, signed in as @smashy.gg). */
export async function searchBluesky(query: string, limit = 25): Promise<FoundPost[]> {
  const s = await signIn();
  const res = await fetch(`${PDS}/app.bsky.feed.searchPosts?q=${encodeURIComponent(query)}&sort=latest&lang=en&limit=${limit}`, {
    headers: { Authorization: `Bearer ${s.accessJwt}` },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  const out = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Bluesky search ${res.status}: ${String(out?.message ?? out?.error ?? res.statusText).slice(0, 200)}`);
  return (out?.posts ?? []) as FoundPost[];
}
