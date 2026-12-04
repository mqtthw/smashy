// The Arcade trainers' link-preview pictures (round 1106): a trainer's page names its card as the picture a link
// shows, and where the pictures aren't in the copy (the open-source one) it keeps the site's own.
import { afterEach, describe, expect, it } from "vitest";
import { CARD_PICTURES_VERSION, SITE_IMAGE, cardMeta, cardPicture } from "@/lib/siteMeta";

const before = process.env.ARCADE_CARD_PICTURES;
afterEach(() => {
  process.env.ARCADE_CARD_PICTURES = before;
});

describe("trainer link pictures", () => {
  it("names the card's file, with the version sites cache it under", () => {
    process.env.ARCADE_CARD_PICTURES = "1";
    expect(cardPicture("di", "DI survival")).toEqual({ url: `/outlines/melee/cards/di.jpg?v=${CARD_PICTURES_VERSION}`, width: 1200, height: 630, alt: "DI survival" });
    const meta = cardMeta("Tech-chase trainer", "A reaction game.", "tech-chase");
    expect(meta.openGraph?.images).toEqual([expect.objectContaining({ url: expect.stringContaining("/cards/tech-chase.jpg") })]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [expect.stringContaining("/cards/tech-chase.jpg")] });
  });

  it("keeps the site's own picture where the cards' pictures aren't served", () => {
    process.env.ARCADE_CARD_PICTURES = "";
    expect(cardPicture("replay", "Watch a replay")).toBe(SITE_IMAGE);
    expect(cardMeta("Does it kill?", "A quiz.", "kill").openGraph?.images).toEqual([SITE_IMAGE]);
  });
});
