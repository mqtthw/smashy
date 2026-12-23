// The badges a player has earned, in their profile's header (rounds 1594 and 1595). Each is a chip; pointing at it
// says what earned it. The counts come from the database (profile_credits), read as the viewer, so a teen's
// stay hidden from guests like the rest of their profile. Nothing shows for a player with no badges.
import Pop from "@/components/ui/Pop";
import Icon from "@/components/ui/Icon";
import { earnedBadges, parseCredits, type Badge, type BadgeTrack } from "@/lib/badges";
import type { MessageKey } from "@/lib/i18n/core";
import { getT } from "@/lib/i18n/server";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

const NAMES: Record<BadgeTrack, readonly [MessageKey, MessageKey, MessageKey]> = {
  champion: ["event.badge.champion.1", "event.badge.champion.2", "event.badge.champion.3"],
  played: ["event.badge.played.1", "event.badge.played.2", "event.badge.played.3"],
  invited: ["people.badge.invited.1", "people.badge.invited.2", "people.badge.invited.3"],
  hosted: ["people.badge.hosted.1", "people.badge.hosted.2", "people.badge.hosted.3"],
  vods: ["people.badge.vods.1", "people.badge.vods.2", "people.badge.vods.3"],
  helped: ["people.badge.helped.1", "people.badge.helped.2", "people.badge.helped.3"],
};
const WHY: Record<BadgeTrack, MessageKey> = { champion: "event.badge.champion.why", played: "event.badge.played.why", invited: "people.badge.invited.why", hosted: "people.badge.hosted.why", vods: "people.badge.vods.why", helped: "people.badge.helped.why" };
const ICONS: Record<BadgeTrack, Parameters<typeof Icon>[0]["name"]> = { champion: "trophy", played: "gamepad", invited: "users", hosted: "calendar", vods: "video", helped: "check" };
/** Plain, then gold-edged, then solid gold. */
const LOOKS = ["badge border border-line font-semibold", "badge border border-brand font-semibold text-brand", "badge border border-transparent bg-[var(--gold)] font-bold text-[var(--on-gold)]"] as const;

/** Kept for the one page view, so the profile can start it early and the badges arrive with the header. */
export const loadBadges = cache(async (userId: string): Promise<Badge[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("profile_credits", { p_user: userId });
  return error ? [] : earnedBadges(parseCredits(data));
});

export default async function ProfileBadges({ userId, isMe }: { userId: string; isMe: boolean }) {
  // Badges are an extra: if the read fails, the profile shows without them.
  const [badges, t] = await Promise.all([loadBadges(userId).catch(() => []), getT()]);
  if (badges.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-1.5 text-sm" aria-label={t("people.badge.aria")}>
      {badges.map((b) => (
        <li key={b.track}>
          <Pop buttonClass={LOOKS[b.tier - 1]} button={<><Icon name={ICONS[b.track]} /> {t(NAMES[b.track][b.tier - 1])}</>}>
            <span>{t(WHY[b.track], { n: b.count })}</span>
            {isMe && b.next !== null && <span className="text-muted"> {t("people.badge.next", { n: b.next })}</span>}
          </Pop>
        </li>
      ))}
    </ul>
  );
}
