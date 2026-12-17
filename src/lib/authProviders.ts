// Which sign-in options Supabase has switched on (round 658). The Google button shows only once Matthew
// turns Google on in Supabase (docs/google-signin-and-email-setup.md), with no code change or deploy.
// Supabase answers this at /auth/v1/settings with the public key; it's kept an hour for every server.
import "server-only";
import { cacheLife } from "next/cache";

export type AuthProviders = { google: boolean };

/** Reads Supabase's public settings; anything unexpected counts as "off" (never a broken button). */
export async function getAuthProviders(): Promise<AuthProviders> {
  "use cache: remote";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let answer: AuthProviders | null = null;
  if (!url || !key) answer = { google: false };
  else {
    try {
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as { external?: Record<string, unknown> };
        answer = { google: data.external?.google === true };
      }
    } catch {
      // Slow or unreachable: counted as "off" below.
    }
  }
  // An hour, not minutes (round 1335): the join window in the layout reads this, so its life is the life of
  // every page's prepared shell. At one minute, Vercel re-made each visited page up to once a minute.
  // A failed read is kept only seconds (scheduled review, round 1339), as isInviteOnly() does: otherwise one slow
  // moment of Supabase's would hide the Google button on every page for an hour or more.
  if (answer) cacheLife("hours");
  else cacheLife("seconds");
  return answer ?? { google: false };
}
