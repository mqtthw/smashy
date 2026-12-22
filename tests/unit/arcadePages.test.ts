// The sitemap's Arcade list (round 1614) must match the folders in app/arcade, so a new game isn't forgotten.
import { existsSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { ARCADE_PAGES } from "@/lib/arcadePages";

it("lists every Arcade page a visitor can open", () => {
  const folders = readdirSync("src/app/arcade", { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "card-shots" && existsSync(`src/app/arcade/${d.name}/page.tsx`)) // card-shots: for making pictures
    .map((d) => d.name);
  expect([...ARCADE_PAGES].sort()).toEqual(folders.sort());
});
