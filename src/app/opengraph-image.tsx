// The default link preview for Smashy (pages without their own).
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { OG_SIZE, OG_TYPE, siteCard } from "@/lib/ogCard";

export const alt = "Smashy: everything Smash. Locals and brackets, clips, results, and guides for new players.";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
  return siteCard();
}
