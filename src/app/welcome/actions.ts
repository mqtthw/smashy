"use server";
// Joining, after sign-in (round 1628). The tag alone makes the profile (createProfile); games, birthday and area
// are steps of their own after it, each saved as it's answered and each skippable, so someone who stops halfway
// still has a working account.

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { signinErrorPath } from "@/lib/authErrors";
import { ADULT_AGE, AGE_BLOCK_COOKIE, MIN_AGE, ageFromBirthdate, birthdateFromForm } from "@/lib/age";
import { parseMains } from "@/lib/characters";
import { GAME_KEYS, type GameKey } from "@/lib/games";
import { contactInfoReason } from "@/lib/guardrails";
import { cleanTag, handleProblem, tagProblem } from "@/lib/handles";
import { getLang, getT } from "@/lib/i18n/server";
import { inviteToUse } from "@/lib/inviteRules";
import { INVITE_COOKIE } from "@/lib/invites";
import { HOME_REGION, isRegion } from "@/lib/regions";
import { RETURN_COOKIE, safeReturnPath, signInPath } from "@/lib/returnTo";
import { recordSignupSource } from "@/lib/signupSourceServer";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getVerifiedUserId } from "@/lib/supabase/server";
import { handleIdeas } from "@/lib/tagIdeas";
import { detectedRegion } from "@/lib/viewerRegion";
import { sendWelcomeMessage } from "@/lib/welcomeMessage";
import { readStep, stepAfter, stepPath, type WelcomeStep } from "@/lib/welcomeSteps";

export type WelcomeState = { error?: string };

/** The first of these handles nobody has. */
async function firstFree(handles: string[]): Promise<string | null> {
  const { data } = await createAdminClient().from("profiles").select("handle").in("handle", handles);
  const used = new Set((data ?? []).map((r: { handle: string }) => r.handle));
  return handles.find((h) => !used.has(h)) ?? null;
}

/** The handle a tag gets, shown under the box as people type. Null when the tag itself can't be used. */
export async function handleForTag(raw: unknown): Promise<string | null> {
  const tag = cleanTag(String(raw ?? "").slice(0, 100));
  if (tagProblem(tag) || !(await getVerifiedUserId())) return null;
  return firstFree(handleIdeas(tag));
}

export type HandleCheck = { state: "free" | "taken" | "invalid"; problem?: string; suggestion?: string };

/** Is this handle free? For people who write their own; when it's taken, offers a close one that isn't. */
export async function checkHandle(raw: unknown): Promise<HandleCheck> {
  const handle = String(raw ?? "").trim().toLowerCase();
  const problem = handleProblem(handle);
  if (problem) return { state: "invalid", problem: (await getT())(problem) };
  if (!(await getVerifiedUserId())) return { state: "invalid" };
  const free = await firstFree([handle, ...handleIdeas(handle)]);
  return free === handle ? { state: "free" } : { state: "taken", suggestion: free ?? undefined };
}

/** The first step: a tag makes the profile. The handle is worked out from it unless they wrote their own. */
export async function createProfile(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const [userId, supabase, t] = await Promise.all([getVerifiedUserId(), createClient(), getT()]);
  // Not a working login (a browser can hold one for a deleted account): cleared. No answer throws instead, and keeps it.
  if (!userId) {
    await supabase.auth.signOut({ scope: "local" });
    redirect(signinErrorPath("again"));
  }

  const cookieStore = await cookies();
  // Turned away for being under 13 in this browser (lib/age.ts), then in by an email sent before that. Signed out first,
  // or /signin would send them straight back here. The account stays: on a shared browser it can be someone else's.
  if (cookieStore.has(AGE_BLOCK_COOKIE)) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/signin");
  }
  const tag = cleanTag(String(formData.get("tag") ?? ""));

  const badTag = tagProblem(tag);
  if (badTag) return { error: t(badTag) };
  // Everything on a profile is public: no links, phone numbers or other contact info anywhere on it.
  if (contactInfoReason(tag)) return { error: t("feed.welcome.err.tagContact") };
  // "auto" is the handle shown under the tag, kept in step by the page; a missing or taken one is replaced here,
  // so the only handle that can be refused is one they wrote themselves.
  const typedHandle = String(formData.get("handle") ?? "").trim().toLowerCase();
  const auto = formData.get("auto") === "1" || !typedHandle;
  const badHandle = auto ? null : handleProblem(typedHandle);
  if (badHandle) return { error: t(badHandle) };
  const wanted = auto ? [...(handleProblem(typedHandle) ? [] : [typedHandle]), ...handleIdeas(tag)] : [typedHandle];

  // Private beta: use the invite code (the database refuses a profile without one while invite-only is on).
  const typed = String(formData.get("invite") ?? "").trim();
  // Open sign-ups have no code box: the code from an invite link (kept in a cookie through sign-in) is
  // used here, so the player who shared the link gets credit. A link's code that doesn't work never
  // stops someone from joining; a typed one (private beta) still has to be right.
  const { code: invite, required } = inviteToUse(typed, cookieStore.get(INVITE_COOKIE)?.value);
  // Check the handle first, so a taken handle doesn't use up the code.
  const handle = await firstFree(wanted);
  if (!handle) return { error: t("feed.welcome.err.handleTaken") };
  let redeemedNow = false;
  if (invite) {
    const { data: before } = await createAdminClient().from("invite_redemptions").select("user_id").eq("user_id", userId).maybeSingle();
    const { error: inviteError } = await supabase.rpc("redeem_invite", { p_code: invite });
    if (inviteError && required) return { error: inviteError.code === "P0001" || inviteError.code === "P0429" ? inviteError.message : t("feed.welcome.err.inviteCheck") };
    if (!before && !inviteError) {
      // A wrong code doesn't raise an error (so the attempt counts toward the hourly limit): check it worked.
      const { data: redeemed } = await createAdminClient().from("invite_redemptions").select("user_id").eq("user_id", userId).maybeSingle();
      if (!redeemed && required) return { error: t("feed.welcome.err.inviteInvalid") };
      redeemedNow = !!redeemed;
    }
  }
  /** If the profile can't be made after all, give the code's use back. */
  const giveCodeBack = async () => {
    if (!redeemedNow) return;
    const db = createAdminClient();
    const { data: r } = await db.from("invite_redemptions").select("code").eq("user_id", userId).maybeSingle();
    await db.from("invite_redemptions").delete().eq("user_id", userId);
    if (r?.code) {
      const { data: c } = await db.from("invite_codes").select("uses").eq("code", r.code).maybeSingle();
      if (c) await db.from("invite_codes").update({ uses: Math.max(0, c.uses - 1) }).eq("code", r.code);
    }
  };

  const row = { id: userId, tag, region: (await detectedRegion()) ?? HOME_REGION, lang: await getLang() };
  let { error } = await supabase.from("profiles").insert({ ...row, handle });
  // Someone took it in the last second: another one, unless they wrote it themselves.
  if (auto && error?.code === "23505" && /handle/.test(error.message)) {
    const other = await firstFree(handleIdeas(tag).slice(1));
    if (other) ({ error } = await supabase.from("profiles").insert({ ...row, handle: other }));
  }
  if (error?.code === "23505" && /handle/.test(error.message)) {
    await giveCodeBack();
    return { error: t("feed.welcome.err.handleTaken") };
  }
  if (error?.code === "P0001") return { error: error.message }; // e.g. invite-only and no code yet
  // 23505 on the id = profile already exists (e.g. the form was submitted twice): that's fine, carry on.
  if (error && error.code !== "23505") {
    console.error("welcome: profile save failed", error.code, error.message);
    await giveCodeBack();
    return { error: t("feed.welcome.err.profile") };
  }

  // Sign-ins that don't pass through /auth/callback (Apple in the iPhone app, an emailed code) are caught here (round 1602).
  await recordSignupSource();
  cookieStore.delete(INVITE_COOKIE);
  // In place of the tag step, so Back doesn't open a form that's already done.
  redirect(stepPath(stepAfter("tag")), RedirectType.replace);
}

/** Signed in to the wrong account (another email, Discord instead of Google): out of it, and back to the choices. */
export async function switchAccount() {
  const back = safeReturnPath((await cookies()).get(RETURN_COOKIE)?.value);
  await (await createClient()).auth.signOut({ scope: "local" });
  redirect(back ? signInPath(back) : "/signin");
}

/** The member answering a step; without a profile they start at the tag. */
async function member() {
  const userId = await getVerifiedUserId();
  if (!userId) redirect("/signin");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("tag").eq("id", userId).maybeSingle();
  if (!profile) redirect("/welcome");
  return { userId, supabase, profile, t: await getT() };
}

/** The hello from @smashyhq, once their age is known (or left out): it differs for adults and teens. Sent once. */
async function welcome({ userId, profile, t }: Awaited<ReturnType<typeof member>>, birthdate: string | null) {
  after(() => sendWelcomeMessage(userId, profile.tag, birthdate, t));
}

export async function skipStep(formData: FormData) {
  const step = readStep(formData.get("step"));
  if (!step || step === "done") redirect(stepPath("done"));
  if (step === "birthday") {
    const m = await member();
    const { data } = await m.supabase.from("private_profile_data").select("date_of_birth").eq("user_id", m.userId).maybeSingle();
    await welcome(m, data?.date_of_birth ?? null);
  }
  redirect(stepPath(stepAfter(step)));
}

export async function saveGames(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const { userId, supabase, t } = await member();
  const games = formData.getAll("games").map(String).filter((g): g is GameKey => GAME_KEYS.includes(g as GameKey));
  const mains = parseMains(formData.get("mains")).filter((m) => games.includes(m.game));
  const { error } = await supabase.from("profiles").update({ games, mains }).eq("id", userId);
  if (error) return failed("games", error, t("common.tryAgain"));
  return next("play");
}

export async function saveBirthday(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const m = await member();
  const { userId, supabase, t } = m;
  const born = birthdateFromForm(formData);
  if (born.kind === "blank" || born.kind === "partial") return { error: t("feed.welcome.err.birthdayPart") };
  if (born.kind === "bad") return { error: t("signin.badDate") };
  if (ageFromBirthdate(born.date) < MIN_AGE) {
    // COPPA: don't keep accounts for under-13s. Delete it and everything tied to it.
    await createAdminClient().auth.admin.deleteUser(userId);
    await supabase.auth.signOut();
    (await cookies()).set(AGE_BLOCK_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
    redirect("/signin");
  }
  const { error } = await supabase.from("private_profile_data").insert({ user_id: userId, date_of_birth: born.date });
  // 23505: already saved (sent twice, or an old member back on this page). It can't be changed, so carry on.
  if (error && error.code !== "23505") return failed("birthday", error, t("feed.welcome.err.birthdaySave"));
  if (!error) {
    // The profile started with the teen settings (no birthday yet): an adult's opens up, as it did when the
    // birthday was asked before the profile was made. The database keeps teens' protected whatever is sent.
    if (ageFromBirthdate(born.date) >= ADULT_AGE) {
      const { error: openError } = await supabase.from("profiles").update({ protected: false }).eq("id", userId);
      if (openError) console.error("welcome: opening the profile failed", openError.code, openError.message);
    }
    await welcome(m, born.date);
  }
  return next("birthday");
}

export async function saveArea(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const { userId, supabase, t } = await member();
  const region = String(formData.get("region") ?? "");
  const city = String(formData.get("home_city") ?? "").trim() || null;
  if (city && city.length > 60) return { error: t("feed.welcome.err.cityLong") };
  if (city && contactInfoReason(city)) return { error: t("feed.welcome.err.cityContact") };
  const { error } = await supabase.from("profiles").update({ home_city: city, ...(isRegion(region) ? { region } : {}) }).eq("id", userId);
  if (error) return failed("area", error, t("common.tryAgain"));
  return next("area");
}

const next = (step: WelcomeStep): never => {
  refresh(); // so Back shows what was just saved, not the empty form that would save over it
  redirect(stepPath(stepAfter(step)));
};

/** The database's own rule messages (P0001) are written for people; anything else gets ours. */
function failed(what: string, error: { code: string; message: string }, ours: string): WelcomeState {
  if (error.code === "P0001") return { error: error.message };
  console.error(`welcome: ${what} save failed`, error.code, error.message);
  return { error: ours };
}
