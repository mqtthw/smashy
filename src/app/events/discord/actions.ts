"use server";
// Turning the weekly Discord post of an area's Smash events on and off (round 1685). The channel's webhook link is a
// key: it's checked by sending the first post, saved where only the server can read it, and never shown again.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readWebhook } from "@/lib/discordMessages";
import { getCityPage } from "@/lib/events";
import { isGameKey } from "@/lib/games";
import { getLang, getT } from "@/lib/i18n/server";
import { sendFirstLocalsPost } from "@/lib/localsPostRun";
import { isRegion } from "@/lib/regions";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVerifiedUserId } from "@/lib/supabase/server";

const MAX_CHANNELS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Per server: a slow-down on trying links one after another, as for an event's channel.
const tries = new Map<string, number[]>();

export async function startLocalsPost(form: FormData): Promise<{ error?: string }> {
  const userId = await getVerifiedUserId();
  if (!userId) redirect("/signin?next=/events/discord");
  const [t, lang] = await Promise.all([getT(), getLang()]);
  const url = readWebhook(String(form.get("link") ?? "").slice(0, 300));
  if (!url) return { error: t("hostrun.err.badWebhook") };
  const region = String(form.get("region") ?? "");
  const city = String(form.get("city") ?? "").slice(0, 80) || null;
  const gameRaw = String(form.get("game") ?? "");
  if (!isRegion(region)) return { error: t("common.tryAgain") };
  if (city && !(await getCityPage(region, city))) return { error: t("common.tryAgain") };
  const area = { region, city, game: isGameKey(gameRaw) ? gameRaw : null, lang };

  const now = Date.now();
  const mine = (tries.get(userId) ?? []).filter((at) => now - at < 10 * 60_000);
  if (mine.length >= 6) return { error: t("hostrun.err.manyTries") };
  tries.set(userId, [...mine, now]);
  const db = createAdminClient();
  // The same channel again changes its area, so it doesn't count toward the limit.
  const { count, error: countError } = await db.from("discord_locals").select("id", { count: "exact", head: true }).eq("created_by", userId).neq("url", url);
  if (countError) return { error: t("common.tryAgain") };
  if ((count ?? 0) >= MAX_CHANNELS) return { error: t("browse.dl.err.limit", { n: MAX_CHANNELS }) };

  const sent = await sendFirstLocalsPost(url, area);
  if (!sent.ok) return { error: t(sent.gone ? "hostrun.err.webhookGone" : sent.refused ? "browse.dl.err.refused" : "hostrun.err.discordDown") };
  // Whoever holds the link holds the channel's key, so a second person pasting it takes the post over.
  const { error } = await db.from("discord_locals").upsert({ url, ...area, created_by: userId, last_run_at: new Date().toISOString() }, { onConflict: "url" });
  if (error) return { error: t("hostrun.err.connectedNotSaved") };
  revalidatePath("/events/discord");
  return {};
}

export async function stopLocalsPost(form: FormData): Promise<{ error?: string }> {
  const userId = await getVerifiedUserId();
  if (!userId) redirect("/signin?next=/events/discord");
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return {};
  const { error } = await createAdminClient().from("discord_locals").delete().eq("id", id).eq("created_by", userId);
  if (error) return { error: (await getT())("hostrun.err.disconnectFailed") };
  revalidatePath("/events/discord");
  return {};
}
