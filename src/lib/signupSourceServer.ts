import "server-only";
// Saves where a new player came from with their account, once (round 1602; see signupSource.ts). Called
// right after sign-in and again when the profile is made: the database keeps only the first answer, and only
// for an account under a day old, so calling it for a returning player does nothing.
import { cookies } from "next/headers";
import { SOURCE_COOKIE, decodeSource } from "@/lib/signupSource";
import { createClient } from "@/lib/supabase/server";

/** Never throws and never blocks signing in. */
export async function recordSignupSource(): Promise<void> {
  try {
    const from = decodeSource((await cookies()).get(SOURCE_COOKIE)?.value);
    const supabase = await createClient();
    await supabase.rpc("record_signup_source", {
      p_referrer: from?.referrer ?? "",
      p_utm: from?.utm ?? "",
      p_landing: from?.landing ?? "",
      p_app: from?.app ?? "",
    });
  } catch {}
}
