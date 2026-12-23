// Link preview for a profile: tag, @handle, city, games and bio.
// Read as a guest: teen profiles (hidden from guests) get the generic card, same as a missing one.
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { GAMES, isGameKey } from "@/lib/games";
import { avatarForCard } from "@/lib/avatars";
import { clip, fitWidth, GAME_COLOR, GameTag, Letter, lines, MUTED, OG_SIZE, OG_TYPE, NO_STORE, oneLine, renderOg, SHORT_CARD, siteCard } from "@/lib/ogCard";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";

export const alt = "A player on Smashy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

type Row = { tag: string; handle: string; home_city: string | null; games: string[] | null; bio: string | null; avatar_path: string | null };

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const handle = (await params).handle.toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(handle) || !hasSupabase()) return siteCard();
  const { data, error } = await createGuestClient().from("profiles").select("tag, handle, home_city, games, bio, avatar_path").eq("handle", handle).maybeSingle();
  if (error) return siteCard(NO_STORE); // round 634
  const p = data as Row | null;
  if (!p) return siteCard(SHORT_CARD);
  // Read as a guest above, so a teen's profile never gets here; adults' pictures are public anyway.
  const picture = p.avatar_path ? await avatarForCard(p.avatar_path) : null;

  const games = (p.games ?? []).filter(isGameKey);
  const sub = [`@${p.handle}`, p.home_city].filter(Boolean).join(" · ");

  const tag = clip(p.tag, 30);
  return renderOg({
    cacheControl: SHORT_CARD,
    label: "Player",
    section: "feed",
    // Without a picture of their own, their letter on the plane.
    picture,
    subject: picture ? null : <Letter name={p.tag} size={360} />,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ ...oneLine, fontWeight: 700, fontSize: fitWidth(tag, 570, 120, 48), lineHeight: 1.1 }}>{tag}</div>
          <div style={{ ...oneLine, fontSize: 36, color: MUTED }}>{sub}</div>
        </div>
        {games.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {games.map((g) => (
              <GameTag key={g} color={GAME_COLOR[g]}>{GAMES[g].short}</GameTag>
            ))}
          </div>
        )}
        {p.bio && <div style={{ ...lines(2), fontSize: 34, lineHeight: 1.3 }}>{clip(p.bio, 80)}</div>}
      </div>
    ),
  });
}
