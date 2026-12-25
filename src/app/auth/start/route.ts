// Where the new sign-in tab starts (lib/signinTab.ts): sends it on to Discord or Google, the same way the
// same-tab buttons do (signin/actions.ts), and leaves a short-lived note so /auth/callback knows the tab
// it comes back in is the extra one.
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { AGE_BLOCK_COOKIE } from "@/lib/age";
import { authErrorCode, signinErrorPath } from "@/lib/authErrors";
import { RETURN_COOKIE, RETURN_MAX_AGE, safeReturnPath } from "@/lib/returnTo";
import { SIGNIN_TAB_COOKIE, SIGNIN_TAB_MAX_AGE, isSignInProvider, oauthRequest } from "@/lib/signinTab";
import { createClient } from "@/lib/supabase/server";

const cookieOptions = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" };

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const provider = searchParams.get("provider");
  // Only Smashy's own buttons start it: a link or picture on another site can't set where sign-in returns to.
  if (!isSignInProvider(provider) || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.redirect(`${origin}/signin`);
  }

  const jar = await cookies();
  // Turned away for being under 13 (lib/age.ts): /signin says so.
  if (jar.has(AGE_BLOCK_COOKIE)) return NextResponse.redirect(`${origin}/signin`);
  const next = safeReturnPath(searchParams.get("next"));
  if (next) jar.set(RETURN_COOKIE, next, { ...cookieOptions, maxAge: RETURN_MAX_AGE });
  else jar.delete(RETURN_COOKIE);
  jar.set(SIGNIN_TAB_COOKIE, "1", { ...cookieOptions, maxAge: SIGNIN_TAB_MAX_AGE });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth(oauthRequest(provider, origin));
  if (error || !data.url) {
    jar.delete(SIGNIN_TAB_COOKIE);
    return NextResponse.redirect(`${origin}${signinErrorPath(authErrorCode(error?.message))}`);
  }
  return NextResponse.redirect(data.url);
}
