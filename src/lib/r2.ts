// Cloudflare R2, where post videos are kept (round 1458, Matthew's choice): sending a video out costs
// nothing there, unlike Supabase, whose free plan allows 5 GB out a month. Server-only: the keys stay
// on the server, and the browser only ever gets short-lived signed links.
//
// Settings (Vercel, Production), all four or R2 stays off and videos keep going to Supabase:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
import "server-only";
import { AwsClient } from "aws4fetch";

const env = () => ({
  account: process.env.R2_ACCOUNT_ID ?? "",
  key: process.env.R2_ACCESS_KEY_ID ?? "",
  secret: process.env.R2_SECRET_ACCESS_KEY ?? "",
  bucket: process.env.R2_BUCKET ?? "",
});

/** Whether R2 is set up. */
export const r2On = () => Object.values(env()).every(Boolean);

let client: { aws: AwsClient; base: string } | null = null;
function r2() {
  if (!client) {
    const e = env();
    client = {
      aws: new AwsClient({ accessKeyId: e.key, secretAccessKey: e.secret, service: "s3", region: "auto" }),
      base: `https://${e.account}.r2.cloudflarestorage.com/${encodeURIComponent(e.bucket)}/`,
    };
  }
  return client;
}

/** A file's key: only the shapes Smashy makes ("<user id>/<random id>.<ext>"), so nothing else can be reached. */
export const R2_KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(mp4|mov|webm)$/i;
const url = (key: string) => {
  if (!R2_KEY.test(key)) throw new Error("Bad R2 key");
  return r2().base + key;
};

/** A link that works for `seconds` without the keys: GET to watch, PUT for the browser's upload. */
export async function r2Link(key: string, method: "GET" | "PUT", seconds: number): Promise<string> {
  const u = new URL(url(key));
  u.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await r2().aws.sign(u.toString(), { method, aws: { signQuery: true } });
  return signed.url;
}

/** Reads a file (null when it isn't there). `maxBytes`: refuses bigger files before downloading them. */
export async function r2Get(key: string, maxBytes: number): Promise<Buffer | "big" | null> {
  const res = await r2().aws.fetch(url(key), { method: "GET" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 read ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > maxBytes) {
    await res.body?.cancel();
    return "big";
  }
  return Buffer.from(await res.arrayBuffer());
}

/** Whether a file is there. Fails when R2 can't be asked. */
export async function r2Has(key: string): Promise<boolean> {
  const res = await r2().aws.fetch(url(key), { method: "HEAD" });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`R2 look ${res.status}`);
  return true;
}

export async function r2Put(key: string, body: Buffer, contentType: string): Promise<void> {
  // Signed first, then sent as plain bytes (round 1526): aws4fetch's own fetch passes the body on as a stream, which
  // goes out without a Content-Length, and R2 turns that down with "411 Length Required" (the first live video, Dec 12).
  const bytes = new Uint8Array(body);
  const signed = await r2().aws.sign(url(key), { method: "PUT", body: bytes, headers: { "content-type": contentType, "cache-control": "public, max-age=31536000, immutable" } });
  const res = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: bytes });
  if (!res.ok) throw new Error(`R2 write ${res.status}`);
}

/** Deletes files (deleting is free on R2; a missing file is fine). */
export async function r2Delete(keys: string[]): Promise<void> {
  await Promise.all(
    keys.map(async (key) => {
      const res = await r2().aws.fetch(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 delete ${res.status}`);
    }),
  );
}
