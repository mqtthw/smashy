// The sitemap's Arcade list (round 1614) must match the folders in app/arcade, so a new game isn't forgotten.
import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARCADE_PAGES, GAME_TRAINERS } from "@/lib/arcadePages";

it("lists every Arcade page a visitor can open", () => {
  const folders = readdirSync("src/app/arcade", { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "card-shots" && existsSync(`src/app/arcade/${d.name}/page.tsx`)) // card-shots: for making pictures
    .map((d) => d.name);
  expect([...ARCADE_PAGES].sort()).toEqual(folders.sort());
});

describe("the trainers linked from game and character pages (round 1636)", () => {
  it("are all real Arcade pages", () => {
    for (const list of Object.values(GAME_TRAINERS)) for (const [page] of list ?? []) expect(ARCADE_PAGES).toContain(page);
  });
});
