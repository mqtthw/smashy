"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/actionErrors";
import { actionProblem } from "@/lib/actionProblem";
import { createClient, getVerifiedUserId } from "@/lib/supabase/server";

async function requireUser() {
  const userId = await getVerifiedUserId();
  if (!userId) redirect("/signin");
  return userId;
}

/** Follow (or request to follow, for protected accounts: the database decides). */
export async function follow(profileId: string): Promise<ActionResult> {
  const userId = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("follows").insert({ follower_id: userId, followee_id: profileId });
  // 23505 = already following (the first answer got lost, or another tab): the page is read again below, so the button
  // says so instead of going back to "Follow" on every press.
  if (error && error.code !== "23505") return actionProblem(error);
  refresh();
  return {};
}

/** Unfollow, or cancel a pending request. */
export async function unfollow(profileId: string): Promise<ActionResult> {
  const userId = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("follows").delete().eq("follower_id", userId).eq("followee_id", profileId);
  if (error) return actionProblem(error);
  refresh();
  return {};
}

export async function acceptFollowRequest(followerId: string): Promise<ActionResult> {
  const userId = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("follows").update({ status: "active" }).eq("follower_id", followerId).eq("followee_id", userId).eq("status", "pending");
  if (error) return actionProblem(error);
  refresh();
  return {};
}

/** Decline a request, or remove an existing follower. */
export async function removeFollower(followerId: string): Promise<ActionResult> {
  const userId = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("follows").delete().eq("follower_id", followerId).eq("followee_id", userId);
  if (error) return actionProblem(error);
  refresh();
  return {};
}
