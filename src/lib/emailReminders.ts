// Who asked for Smashy's emails (round 1697). Off for everyone until they switch it on, and the switch only shows once the
// site has a key to send with (RESEND_API_KEY), so nobody can ask for an email that can't come. Server-only.
import "server-only";
import { createAdminClient } from "./supabase/admin";

export const canEmail = () => Boolean(process.env.RESEND_API_KEY?.trim());

/** Whether this member gets the emails; null when Smashy can't send any, or it couldn't be read (the switch stays away). */
export async function emailRemindersOn(userId: string): Promise<boolean | null> {
  if (!canEmail()) return null;
  const { data, error } = await createAdminClient().from("email_reminders").select("user_id").eq("user_id", userId).maybeSingle();
  return error ? null : Boolean(data);
}

/** The address an account signs in with, once it's confirmed. */
export async function addressOf(userId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().auth.admin.getUserById(userId);
  if (error) throw error;
  return data.user?.email_confirmed_at ? (data.user.email ?? null) : null;
}

export async function startEmails(userId: string): Promise<void> {
  const { error } = await createAdminClient().from("email_reminders").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error) throw error;
}

export async function stopEmails(who: { userId: string } | { token: string }): Promise<void> {
  const q = createAdminClient().from("email_reminders").delete();
  const { error } = await ("token" in who ? q.eq("token", who.token) : q.eq("user_id", who.userId));
  if (error) throw error;
}

export const isStopToken = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
