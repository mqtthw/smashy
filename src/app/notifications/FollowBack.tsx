"use client";

import { useState } from "react";
import FollowButton from "@/components/social/FollowButton";
import type { FollowState } from "@/lib/follows";

/**
 * "Follow" beside a new follower you don't follow yet. Once you press it, it stays and says "Following": the list
 * is read again after a follow, and the button used to vanish from under your finger (round 1625).
 */
export default function FollowBack({ profileId, state, isProtected }: { profileId: string; state: FollowState; isProtected: boolean }) {
  const [offered] = useState(state === "none");
  if (!offered) return null;
  return <FollowButton profileId={profileId} state={state} isProtected={isProtected} signedIn />;
}
