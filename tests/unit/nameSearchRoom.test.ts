import { describe, expect, it, vi } from "vitest";
import { NAME_SEARCH_PER_MINUTE, nameSearchRoom } from "@/lib/startgg";

// Round 1609: a tournament name search asks start.gg only while the site has room, checked at the moment
// it really asks (inside the kept function), not before the kept answer is looked at.
describe("nameSearchRoom", () => {
  it("asks the site's count for one slot under the name-search pace", async () => {
    const take = vi.fn(async () => 1);
    expect(await nameSearchRoom(take, 0)).toBe(true);
    expect(take).toHaveBeenCalledWith(1, NAME_SEARCH_PER_MINUTE);
  });
  it("says no when the site has no room", async () => {
    expect(await nameSearchRoom(async () => 0, 0)).toBe(false);
  });
  it("says no without asking when this server alone is that busy", async () => {
    const take = vi.fn(async () => 1);
    expect(await nameSearchRoom(take, NAME_SEARCH_PER_MINUTE)).toBe(false);
    expect(take).not.toHaveBeenCalled();
  });
  it("goes ahead when the shared count can't be asked", async () => {
    expect(await nameSearchRoom(async () => null, 0)).toBe(true);
    expect(await nameSearchRoom(async () => { throw new Error("database slow"); }, 0)).toBe(true);
  });
});
