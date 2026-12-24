import "server-only";
// Posting as @smashy.gg on Bluesky for the assistant (docs/persona/). Bluesky's API is free; it signs in with an
// app password (BLUESKY_APP_PASSWORD, a Vercel secret), not the account's real password.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type FoundPost, blueskyLinkFacets, blueskyPostUrl, linkCard } from "@/lib/personaRules";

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

type Session = { accessJwt: string; did: string; pds: string; until: number };
let session: Session | null = null;

/** Signs in with the app password; the sign-in is reused for 20 minutes within one server instance. */
async function signIn(): Promise<Session> {
  if (session && session.until > Date.now()) return session;
  const password = process.env.BLUESKY_APP_PASSWORD?.trim();
  if (!password) throw new Error("BLUESKY_APP_PASSWORD is not set");
  const out = await xrpc<{ accessJwt: string; did: string; didDoc?: { service?: { id?: string; serviceEndpoint?: string }[] } }>("com.atproto.server.createSession", { identifier: BLUESKY_HANDLE, password });
  // The server that really holds the account: videos need its name.
  const pds = out.didDoc?.service?.find((x) => x.id?.endsWith("#atproto_pds"))?.serviceEndpoint ?? "https://bsky.social";
  session = { accessJwt: out.accessJwt, did: out.did, pds, until: Date.now() + 20 * 60_000 };
  return session;
}

type Ref = { uri: string; cid: string };

// ── Pictures and videos (round 1635; Matthew: "I don't need to attach photos or videos myself") ──────────────

type Blob = { $type: "blob"; ref: { $link: string }; mimeType: string; size: number };
type Job = { jobId?: string; state?: string; blob?: Blob; error?: string; message?: string };
export type PostVideo = { slug: string; shows: string; width: number; height: number };

const VIDEO = "https://video.bsky.app/xrpc";
const THUMB_MAX = 1_000_000; // Bluesky's limit for a link card's picture

/**
 * A file from public/. Read from disk, never over the web: Smashy's bot protection answers its own server's visits with
 * a check page. next.config.ts packs these files into the two routes that post (outputFileTracingIncludes).
 */
async function publicFile(name: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await readFile(path.join(process.cwd(), "public", name)));
}

/** Puts a file on Smashy's Bluesky account, ready to go in a post. */
async function uploadBlob(s: Session, data: Uint8Array<ArrayBuffer>, type: string): Promise<Blob> {
  const res = await fetch(`${PDS}/com.atproto.repo.uploadBlob`, {
    method: "POST",
    headers: { "Content-Type": type, Authorization: `Bearer ${s.accessJwt}` },
    body: data,
    signal: AbortSignal.timeout(45_000),
  });
  const out = (await res.json().catch(() => null)) as { blob?: Blob; message?: string } | null;
  if (!res.ok || !out?.blob) throw new Error(`Bluesky upload ${res.status}: ${out?.message ?? res.statusText}`);
  return out.blob;
}

/**
 * Bluesky's video service gets the video ready before the post goes up. A video it has seen before comes back as an
 * error that still carries the finished video, so the blob counts and not the status.
 */
async function prepareVideo(s: Session, data: Uint8Array<ArrayBuffer>, name: string, waitMs = 60_000): Promise<Blob> {
  const ask = new URLSearchParams({ aud: `did:web:${new URL(s.pds).host}`, lxm: "com.atproto.repo.uploadBlob", exp: String(Math.floor(Date.now() / 1000) + 30 * 60) });
  const auth = await fetch(`${PDS}/com.atproto.server.getServiceAuth?${ask}`, { headers: { Authorization: `Bearer ${s.accessJwt}` }, signal: AbortSignal.timeout(10_000) });
  const { token } = (await auth.json().catch(() => ({}))) as { token?: string };
  if (!auth.ok || !token) throw new Error(`Bluesky video sign-in ${auth.status}`);
  const up = await fetch(`${VIDEO}/app.bsky.video.uploadVideo?${new URLSearchParams({ did: s.did, name })}`, {
    method: "POST",
    headers: { "Content-Type": "video/mp4", Authorization: `Bearer ${token}` },
    body: data,
    signal: AbortSignal.timeout(45_000),
  });
  const answer = (await up.json().catch(() => ({}))) as Job & { jobStatus?: Job };
  let job: Job = answer.jobStatus ?? answer;
  const until = Date.now() + waitMs;
  while (!job.blob) {
    if (!job.jobId || job.state === "JOB_STATE_FAILED" || Date.now() > until) throw new Error(`Bluesky video: ${job.error ?? job.message ?? job.state ?? up.status}`);
    await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(`${VIDEO}/app.bsky.video.getJobStatus?jobId=${encodeURIComponent(job.jobId)}`, { signal: AbortSignal.timeout(10_000) });
    job = { jobId: job.jobId, ...((await res.json().catch(() => ({}))) as { jobStatus?: Job }).jobStatus };
  }
  return job.blob;
}

/** A post's video. If the video service won't take it, the plain upload does: that one shows a few seconds late. */
async function videoEmbed(s: Session, v: PostVideo): Promise<object> {
  const data = await publicFile(`social/${v.slug}.mp4`);
  const video = await prepareVideo(s, data, `${v.slug}.mp4`).catch((e) => {
    console.warn("persona: Bluesky video service, using the plain upload:", e instanceof Error ? e.message : e);
    return uploadBlob(s, data, "video/mp4");
  });
  return { $type: "app.bsky.embed.video", video, alt: v.shows, aspectRatio: { width: v.width, height: v.height } };
}

/** The picture card for the Smashy page a post links to: Bluesky doesn't make one itself. Never stops a post. */
async function linkEmbed(s: Session, text: string): Promise<object | null> {
  const card = linkCard(text);
  if (!card) return null;
  const { picture, ...external } = card;
  try {
    const image = await publicFile(picture);
    if (image.byteLength > THUMB_MAX) throw new Error(`${picture} is over 1 MB`);
    return { $type: "app.bsky.embed.external", external: { ...external, thumb: await uploadBlob(s, image, "image/jpeg") } };
  } catch (e) {
    console.warn("persona: link card without its picture:", e instanceof Error ? e.message : e);
    return { $type: "app.bsky.embed.external", external };
  }
}

async function createPost(text: string, reply?: { root: Ref; parent: Ref }, video?: PostVideo | null): Promise<string> {
  const s = await signIn();
  const embed = video ? await videoEmbed(s, video) : reply ? null : await linkEmbed(s, text);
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
        ...(embed ? { embed } : {}),
      },
    },
    s.accessJwt,
  );
  return blueskyPostUrl(BLUESKY_HANDLE, out.uri);
}

/** Posts the text, with its video or its link's picture card, and returns the post's address. */
export const postToBluesky = (text: string, video?: PostVideo | null) => createPost(text, undefined, video);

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
