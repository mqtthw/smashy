import "server-only";
// A welcome message from Smashy's own account (@smashyhq) to every new account (round 705): thanks for joining,
// and where to send feedback. Adults get the Discord invite as a link. Teens and accounts without a birthday
// (which count as teens) get the same message pointing to the Discord link on their Profile page instead: chats
// in the teen group can't hold links (the database refuses them), and Smashy's own staff account stays out of
// teen chats after this one message.
import { ADULT_AGE, ageFromBirthdate } from "./age";
import { DISCORD_INVITE } from "./contact";
import { DEFAULT_LANG, isLang, translate, type MessageKey, type Values } from "./i18n/core";
import { OFFICIAL_HANDLE } from "./officialHost";
import { createAdminClient } from "./supabase/admin";

type Tr = (key: MessageKey, values?: Values) => string;

/** The message's text for an adult or a teen (plain logic, for tests). */
export function welcomeMessageBody(t: Tr, adult: boolean, tag: string): string {
  return adult ? t("people.welcomeDm.adult", { tag, link: DISCORD_INVITE }) : t("people.welcomeDm.teen", { tag });
}

/** Sends it once (one chat per pair of accounts: an existing chat means it was already sent). Never throws. */
export async function sendWelcomeMessage(userId: string, tag: string, birthdate: string | null, t: Tr): Promise<void> {
  const db = createAdminClient();
  let made: string | null = null; // the chat, once created
  try {
    const { data: official } = await db.from("profiles").select("id").eq("handle", OFFICIAL_HANDLE).maybeSingle();
    if (!official || official.id === userId) return;
    const adult = !!birthdate && ageFromBirthdate(birthdate) >= ADULT_AGE;
    const key = [official.id, userId].sort().join(":");
    const { data: conv, error } = await db
      .from("conversations")
      .insert({ kind: "direct", age_band: adult ? "adult" : "teen", direct_key: key, created_by: official.id })
      .select("id")
      .single();
    if (error) {
      if (error.code !== "23505") console.error("welcome message: chat not made", error.code, error.message);
      return;
    }
    made = conv.id;
    const { error: membersError } = await db.from("conversation_members").insert([
      { conversation_id: conv.id, user_id: official.id, status: "active" },
      { conversation_id: conv.id, user_id: userId, status: "active" },
    ]);
    if (membersError) throw membersError;
    const { error: messageError } = await db.from("messages").insert({ conversation_id: conv.id, sender_id: official.id, body: welcomeMessageBody(t, adult, tag) });
    if (messageError) throw messageError;
  } catch (e) {
    console.error("welcome message failed", e instanceof Error ? e.message : e);
    // Don't leave a chat with no members or no message behind (round 717): it would hold the pair's
    // one chat key, so the member could never open a chat with the official account.
    if (made) await db.from("conversations").delete().eq("id", made).then(({ error }) => error && console.error("welcome message: cleanup failed", error.message), () => {});
  }
}

/**
 * The same hello for new accounts that stopped before the birthday step (round 1628), where it's normally sent.
 * Runs with the daily job: accounts an hour to three days old that have no chat with @smashyhq yet.
 */
export async function sendMissedWelcomes(now = Date.now()): Promise<number> {
  const db = createAdminClient();
  const { data: official } = await db.from("profiles").select("id").eq("handle", OFFICIAL_HANDLE).maybeSingle();
  if (!official) return 0;
  const { data: people, error } = await db
    .from("profiles")
    .select("id, tag, lang")
    .gte("created_at", new Date(now - 3 * 86_400_000).toISOString())
    .lte("created_at", new Date(now - 3_600_000).toISOString())
    .neq("id", official.id)
    .limit(200);
  if (error) throw new Error(`new accounts: ${error.message}`);
  if (!people.length) return 0;
  const key = (id: string) => [official.id, id].sort().join(":");
  const [{ data: chats, error: chatsError }, { data: births }] = await Promise.all([
    db.from("conversations").select("direct_key").in("direct_key", people.map((p) => key(p.id))),
    db.from("private_profile_data").select("user_id, date_of_birth").in("user_id", people.map((p) => p.id)),
  ]);
  if (chatsError) throw new Error(`welcome chats: ${chatsError.message}`);
  const greeted = new Set(chats.map((c) => c.direct_key));
  const born = new Map((births ?? []).map((b) => [b.user_id, b.date_of_birth]));
  const missed = people.filter((p) => !greeted.has(key(p.id)));
  for (const p of missed) {
    const lang = isLang(p.lang) ? p.lang : DEFAULT_LANG;
    await sendWelcomeMessage(p.id, p.tag, born.get(p.id) ?? null, (k, v) => translate(lang, k, v));
  }
  return missed.length;
}
