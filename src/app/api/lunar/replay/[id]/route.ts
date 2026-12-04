// One game's replay file from Lunar Melee, passed on to Smashy's replay player (round 1111, lib/lunar.ts). Lunar's
// download answers with a redirect to an address that other sites' pages may not read, so the browser can't fetch it
// itself; this fetches it and passes it on. A replay never changes, so the answer is marked to be kept for good: the
// CDN serves every later ask for the same game without running this again. Nothing is stored by Smashy.
import { LUNAR_API, LUNAR_MAX_BYTES, isLunarReplayId } from "@/lib/lunar";

const noStore = { "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isLunarReplayId(id)) return new Response("Not found", { status: 404, headers: noStore });
  let from: Response;
  try {
    // Who's asking, as Lunar's fair-use notes ask (and a time limit, so a slow answer doesn't hold a function open).
    from = await fetch(`${LUNAR_API}/api/replays/${id}/download`, { headers: { "user-agent": "smashy.gg replay player (+https://smashy.gg)" }, signal: AbortSignal.timeout(20_000) });
  } catch {
    return new Response("Lunar Melee didn't answer.", { status: 502, headers: noStore });
  }
  if (from.status === 404) return new Response("Not found", { status: 404, headers: noStore });
  if (!from.ok || !from.body) return new Response("Lunar Melee couldn't send that game.", { status: from.status === 429 ? 429 : 502, headers: noStore });
  // Stops a file that's far bigger than any replay.
  let seen = 0;
  const capped = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, out) {
      seen += chunk.byteLength;
      if (seen > LUNAR_MAX_BYTES) out.error(new Error("too big"));
      else out.enqueue(chunk);
    },
  });
  // Sent as a gzip file (a replay shrinks to about a quarter), streamed as it arrives; lib/lunar.ts unpacks it. As a
  // file, not with a Content-Encoding header: the server in front may drop or replace that header (the dev server
  // dropped it), and then the browser would hand the page packed bytes without saying so.
  // (The cast: TypeScript's CompressionStream takes any bytes, which it won't accept where a stream of Uint8Array is piped in.)
  const gzip = new CompressionStream("gzip") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
  return new Response(from.body.pipeThrough(capped).pipeThrough(gzip), {
    headers: {
      "content-type": "application/gzip",
      "cache-control": "public, max-age=31536000, immutable",
      "x-robots-tag": "noindex",
    },
  });
}
