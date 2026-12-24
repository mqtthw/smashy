// Visits from links (20270126000000_link_visits.sql): a guest can add one, in plain short words, and read nothing.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, guest, hasDb } from "./helpers";

describe.skipIf(!hasDb)("link visits", () => {
  const source = `testdb-${randomUUID().slice(0, 8)}`;
  const rows = async () => (await admin.from("link_visits").select("area, visits").eq("source", source).order("area")).data;
  const count = (p_source: string, p_area: string) => guest().rpc("count_link_visit", { p_source, p_area });

  afterAll(async () => {
    await admin.from("link_visits").delete().eq("source", source);
  });

  it("adds up a source's visits by area", async () => {
    expect((await count(source, "/play")).error).toBeNull();
    await count(source, "/play");
    await count(source, "/arcade/kill");
    expect(await rows()).toEqual([{ area: "/arcade/kill", visits: 1 }, { area: "/play", visits: 2 }]);
  });

  it("ignores anything that isn't a plain word and a plain path", async () => {
    const before = await rows();
    await count(`${source}<b>`, "/play");
    await count(source, "/play?x=1");
    await count(source, "play");
    await count(source, `/${"x".repeat(80)}`);
    expect(await rows()).toEqual(before);
    expect((await admin.from("link_visits").select("source").like("source", `${source}<%`)).data).toEqual([]);
  });

  it("can't be read or written directly", async () => {
    expect((await guest().from("link_visits").select("source")).data ?? []).toEqual([]);
    expect((await guest().from("link_visits").insert({ source, area: "/x", visits: 999 })).error).not.toBeNull();
  });
});
