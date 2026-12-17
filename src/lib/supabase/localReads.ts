// Keeps the saved-sets reads of a server running on someone's computer on its disk (round 1334).
//
// `npm run dev` talks to the live database, and a dev server keeps nothing between restarts. The Rankings,
// character and player pages need every saved set of a game (15 requests of 1,000 sets for Melee alone), so
// every browser check on a freshly started dev server read them all again. On 2026-12-10 that was 486 of
// the 513 set-list requests in five hours (Supabase request log; the live site made 27): more outgoing data
// than everything the live site read, on a plan whose outgoing data had already run out (round 1263).
//
// Saved sets are history: a finished bracket's sets don't change, and new brackets arrive a few times a
// week. So off Vercel (dev, `next start`, a build on a computer; never the live site, never tests) those
// reads are kept in node_modules/.cache for 12 hours. SMASHY_FRESH_READS=1 turns it off.
import { createHash } from "node:crypto";

// The file and path tools are fetched by name when used, not imported (round 1580). Imported, the build saw
// "reads some .json file in the project" and packed every .json in the repository (165 MB of Arcade game files,
// the phone app's build notes) into every server function on Vercel, which bills for that storage.
const files = () => process.getBuiltinModule("node:fs/promises");
const paths = () => process.getBuiltinModule("node:path");

/** How long a computer reuses a saved read. */
export const LOCAL_READ_HOURS = 12;

/** The tables kept: big, read whole, and unchanged from hour to hour. */
const KEPT_TABLES = new Set(["major_sets"]);

type Env = Record<string, string | undefined>;

/** True on someone's computer only: Vercel serves (and builds) what people see, and tests need the real answer. */
export function keepsLocalReads(env: Env = process.env): boolean {
  return !env.VERCEL && !env.CI && !env.VITEST && env.NODE_ENV !== "test" && env.SMASHY_FRESH_READS !== "1";
}

/** Only plain reads of the kept tables: never a change, a count, a function call, sign-in or a file. */
export function isKeepable(url: string, method: string | undefined): boolean {
  if ((method ?? "GET").toUpperCase() !== "GET") return false;
  const { pathname } = new URL(url);
  return pathname.startsWith("/rest/v1/") && KEPT_TABLES.has(pathname.slice("/rest/v1/".length));
}

/**
 * The saved copy's file name: the address plus the headers that change the answer. The key is hashed in
 * (the guest and the server key see different rows), so it never reaches the disk itself.
 */
export function localReadKey(url: string, headers: Headers): string {
  const parts = [url, ...["apikey", "authorization", "accept", "prefer", "range", "accept-profile"].map((h) => headers.get(h) ?? "")];
  return createHash("sha256").update(parts.join("\n")).digest("hex");
}

type Saved = { status: number; headers: [string, string][]; body: string };
const KEPT_HEADERS = ["content-type", "content-range", "content-profile", "preference-applied"];

const folder = () => paths().join(process.cwd(), "node_modules", ".cache", "smashy-local-reads");

/** `fetch` for a kept table: a saved copy if there's a fresh one, else the real read, saved for next time. */
export async function localReadFetch(real: typeof fetch, input: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1]): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!isKeepable(url, init?.method)) return real(input, init);
  const file = paths().join(folder(), `${localReadKey(url, new Headers(init?.headers))}.json`);
  const { mkdir, readFile, rename, stat, writeFile } = files();
  try {
    const { mtimeMs } = await stat(file);
    if (Date.now() - mtimeMs < LOCAL_READ_HOURS * 3600_000) {
      const saved = JSON.parse(await readFile(file, "utf8")) as Saved;
      return new Response(saved.body, { status: saved.status, headers: saved.headers });
    }
  } catch {
    // No copy yet (or an unreadable one): read it for real.
  }
  const res = await real(input, init);
  if (res.status !== 200 && res.status !== 206) return res;
  const body = await res.text();
  const headers = KEPT_HEADERS.flatMap((h): [string, string][] => (res.headers.get(h) ? [[h, res.headers.get(h)!]] : []));
  try {
    await mkdir(folder(), { recursive: true });
    // Written beside it and renamed: two servers never read a half-written file.
    const temp = `${file}.${process.pid}.tmp`;
    await writeFile(temp, JSON.stringify({ status: res.status, headers, body } satisfies Saved));
    await rename(temp, file);
  } catch {
    // A full or locked disk never fails the page: the answer is simply not kept.
  }
  return new Response(body, { status: res.status, headers });
}
