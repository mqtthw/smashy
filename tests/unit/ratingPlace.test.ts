// The rating place on a player's page (components/history/PlayerRating.tsx) in French: "1er", not "1e".
import { expect, it } from "vitest";
import { placeIn, translate } from "@/lib/i18n/core";

it("says a player's rating place in French with the right ending", () => {
  const line = (n: number) => translate("fr", "history.rank.player.place", { rank: placeIn("fr", n), n: 250, game: "Melee" });
  expect(line(1)).toBe("1er sur 250 joueurs Melee cotés");
  expect(line(2)).toBe("2e sur 250 joueurs Melee cotés");
});
