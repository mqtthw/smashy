"use server";
// Replay clips (round 1043): save one to My clips, rename or delete it, and post it to the feed. The clip arrives as
// packed text from the replay player; it's unpacked here before saving, so only real clips are stored. The database
// keeps each member to their own clips (lib/../supabase/migrations/20270125680000_replay_clips.sql).
import { revalidatePath } from "next/cache";
import { createPost } from "@/app/feed-actions";
import { ADULT_AGE, ageFromBirthdate } from "@/lib/age";
import { contactInfoReason } from "@/lib/guardrails";
import { getT } from "@/lib/i18n/server";
import { clipSummary, decodeClip, MAX_CLIP_FRAMES, MIN_CLIP_FRAMES } from "@/lib/replayClip";
import { createClient, getVerifiedUserId } from "@/lib/supabase/server";

export type ClipResult = { id?: string; postId?: string; error?: string };

const cleanTitle = (raw: unknown) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

/** Clip titles are public, so members under 18 (or with no birthday on file) can't put contact info in one, as in posts. */
async function teenContact(userId: string, name: string): Promise<boolean> {
  if (!contactInfoReason(name)) return false;
  const { data, error } = await (await createClient()).from("private_profile_data").select("date_of_birth").eq("user_id", userId).maybeSingle();
  return !!error || !data?.date_of_birth || ageFromBirthdate(data.date_of_birth) < ADULT_AGE;
}

export async function saveReplayClip(data: string, title: string): Promise<ClipResult> {
  const t = await getT();
  const userId = await getVerifiedUserId();
  if (!userId) return { error: t("play.clip.signIn") };
  const name = cleanTitle(title);
  if (!name) return { error: t("play.clip.needTitle") };
  if (await teenContact(userId, name)) return { error: t("play.err.notAllowed") };
  let clip;
  try {
    clip = await decodeClip(data);
  } catch {
    return { error: t("play.clip.bad") };
  }
  if (clip.frames < MIN_CLIP_FRAMES || clip.frames > MAX_CLIP_FRAMES) return { error: t("play.clip.length", { n: MAX_CLIP_FRAMES / 60 }) };
  const summary = clipSummary(clip);
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("replay_clips")
    .insert({ user_id: userId, title: name, stage: summary.stage.slice(0, 60), frames: clip.frames, players: summary.players.slice(0, 4), data })
    .select("id")
    .single();
  if (error) {
    if (error.hint === "clips_daily") return { error: t("play.clip.tooManyToday") };
    if (error.hint === "clips_kept") return { error: t("play.clip.tooManyKept") };
    if (error.hint === "clip_contact") return { error: t("play.err.notAllowed") }; // the database's own check of the title
    console.error("saveReplayClip failed", error.code, error.message);
    return { error: t("play.clip.saveFailed") };
  }
  revalidatePath("/replays/clips");
  return { id: row.id };
}

export async function renameReplayClip(id: string, title: string): Promise<ClipResult> {
  const t = await getT();
  const userId = await getVerifiedUserId();
  if (!userId) return { error: t("play.clip.signIn") };
  const name = cleanTitle(title);
  if (!name) return { error: t("play.clip.needTitle") };
  if (await teenContact(userId, name)) return { error: t("play.err.notAllowed") };
  const { error } = await (await createClient()).from("replay_clips").update({ title: name }).eq("id", id).eq("user_id", userId);
  if (error) return { error: t(error.hint === "clip_contact" ? "play.err.notAllowed" : "play.clip.saveFailed") };
  revalidatePath("/replays/clips");
  revalidatePath(`/clips/${id}`);
  return { id };
}

/** Deletes a clip; posts that had it keep their words, without the clip. */
export async function deleteReplayClip(id: string): Promise<ClipResult> {
  const t = await getT();
  const userId = await getVerifiedUserId();
  if (!userId) return { error: t("play.clip.signIn") };
  const { error } = await (await createClient()).from("replay_clips").delete().eq("id", id).eq("user_id", userId);
  if (error) return { error: t("play.clip.saveFailed") };
  revalidatePath("/replays/clips");
  return { id };
}

/** Posts a saved clip to the feed with the member's words (the clip's title when they leave them out). */
export async function postReplayClip(id: string, body: string, spoiler: boolean): Promise<ClipResult> {
  const t = await getT();
  const userId = await getVerifiedUserId();
  if (!userId) return { error: t("play.clip.signIn") };
  const { data: clip } = await (await createClient()).from("replay_clips").select("id, title").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!clip) return { error: t("play.clip.gone") };
  const form = new FormData();
  form.set("body", body.trim() || clip.title);
  form.set("game", "melee");
  form.set("character", "");
  form.set("replay_clip", clip.id);
  if (spoiler) form.set("spoiler", "on");
  const res = await createPost({}, form);
  if (res.error && !res.ok) return { error: res.error };
  revalidatePath(`/clips/${id}`);
  return { id, postId: (await latestClipPost(userId, id)) ?? undefined };
}

async function latestClipPost(userId: string, clipId: string): Promise<string | null> {
  const { data } = await (await createClient()).from("posts").select("id").eq("author_id", userId).eq("replay_clip_id", clipId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.id ?? null;
}
