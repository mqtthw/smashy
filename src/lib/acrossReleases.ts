// Big answers that stay kept when a new version of the site goes live (round 1657). "use cache" copies don't: their
// key includes the build, so after every daily release the whole site read its biggest lists again, about 7 MB of the
// free plan's 160 MB a day, though hardly any of it had changed. This is Next's older cache, which its own docs point to
// for exactly this ("Persistence across deploys").
//
// For rows as the database has them, not worked-out answers: the code reading a copy may be newer than the code that
// saved it. Put what makes the data new in the key (when it was saved, how many rows there are), and change the "v1"
// in a caller's key when it asks for other columns.
import "server-only";
import { unstable_cache } from "next/cache";

/**
 * `read`'s answer, kept under `key` for up to `days` by every server and every later release. Under 2 MB. A failed read
 * throws and isn't kept.
 */
export function acrossReleases<T>(key: string, read: () => Promise<T>, { days, tags = [] }: { days: number; tags?: string[] }): Promise<T> {
  // The cache puts the function's own text in its key, and the built text can differ from release to release: a fixed
  // text makes `key` the only thing that counts.
  const work = Object.assign(async () => read(), { toString: () => "acrossReleases" });
  return unstable_cache(work, [key], { revalidate: days * 86400, tags })();
}
