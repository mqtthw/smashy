// Replay clips (round 1043): a saved clip is its owner's alone until it's on a post; then it follows the post's own
// rules (teen posts need a Smashy profile). A post can only carry its own author's clip.
import { afterAll, describe, expect, it } from "vitest";
import { cleanup, guest, hasDb, makeUser } from "./helpers";

const clip = (userId: string, title = "Test clip") => ({ user_id: userId, title, stage: "Final Destination", frames: 120, players: [{ port: 1, name: "A", kind: 1, colour: 0 }], data: "H4sIAAAAAAAAA0tMSgYAoJ94DwQAAAA=" });

describe.skipIf(!hasDb)("replay clips", () => {
  afterAll(cleanup);

  it("keeps a saved clip private until it's posted, then shows it with the post", async () => {
    const owner = await makeUser("ClipOwner");
    const other = await makeUser("ClipOther");
    const { data: row, error } = await owner.c.from("replay_clips").insert(clip(owner.id)).select("id").single();
    expect(error).toBeNull();
    const id = row!.id;
    // Only the owner sees it while it's saved.
    expect((await owner.c.from("replay_clips").select("id").eq("id", id)).data).toHaveLength(1);
    expect((await other.c.from("replay_clips").select("id").eq("id", id)).data).toHaveLength(0);
    expect((await guest().from("replay_clips").select("id").eq("id", id)).data).toHaveLength(0);
    // Someone else can't put it on their post, or rename or delete it.
    expect((await other.c.from("posts").insert({ author_id: other.id, body: "mine now", game: "melee", replay_clip_id: id })).error).not.toBeNull();
    await other.c.from("replay_clips").update({ title: "hijacked" }).eq("id", id);
    await other.c.from("replay_clips").delete().eq("id", id);
    expect((await owner.c.from("replay_clips").select("title").eq("id", id).single()).data?.title).toBe("Test clip");
    // Posted by its owner: everyone who can see the post can watch it.
    const { error: postError } = await owner.c.from("posts").insert({ author_id: owner.id, body: "look at this", game: "melee", replay_clip_id: id });
    expect(postError).toBeNull();
    expect((await other.c.from("replay_clips").select("data").eq("id", id)).data).toHaveLength(1);
    expect((await guest().from("replay_clips").select("id").eq("id", id)).data).toHaveLength(1);
    // The owner can rename it; nobody can make one for someone else.
    expect((await owner.c.from("replay_clips").update({ title: "Renamed" }).eq("id", id)).error).toBeNull();
    expect((await other.c.from("replay_clips").insert(clip(owner.id))).error).not.toBeNull();
  });

  it("a teen's posted clip needs a Smashy profile to watch", async () => {
    const teen = await makeUser("ClipTeen", { teen: true });
    const { data: row } = await teen.c.from("replay_clips").insert(clip(teen.id)).select("id").single();
    expect((await teen.c.from("posts").insert({ author_id: teen.id, body: "my combo", game: "melee", replay_clip_id: row!.id })).error).toBeNull();
    expect((await guest().from("replay_clips").select("id").eq("id", row!.id)).data).toHaveLength(0);
    const adult = await makeUser("ClipViewer");
    expect((await adult.c.from("replay_clips").select("id").eq("id", row!.id)).data).toHaveLength(1);
  });

  // Bug hunt 2026-12-23 (dbperm-4): a clip's title is public, so it follows the same rule as a teen's posts.
  it("a teen can't put contact info in a clip's title, when saving or renaming; an adult can", async () => {
    const teen = await makeUser("ClipTeen2", { teen: true });
    const refused = await teen.c.from("replay_clips").insert(clip(teen.id, "add me on snap teo123"));
    expect(refused.error?.message).toMatch(/contact info/);
    expect(refused.error?.hint).toBe("clip_contact"); // the site shows its own message for this
    const { data: row, error } = await teen.c.from("replay_clips").insert(clip(teen.id, "Ken combo off the ledge")).select("id").single();
    expect(error).toBeNull();
    expect((await teen.c.from("replay_clips").update({ title: "call me 210 555 0199" }).eq("id", row!.id)).error?.message).toMatch(/contact info/);
    expect((await teen.c.from("replay_clips").update({ title: "Four stock" }).eq("id", row!.id)).error).toBeNull();
    const adult = await makeUser("ClipAdult");
    expect((await adult.c.from("replay_clips").insert(clip(adult.id, "more on twitch.tv/adultplayer"))).error).toBeNull();
  });

  it("refuses a clip that's too long or too big", async () => {
    const u = await makeUser("ClipLimits");
    expect((await u.c.from("replay_clips").insert({ ...clip(u.id), frames: 1801 })).error).not.toBeNull();
    expect((await u.c.from("replay_clips").insert({ ...clip(u.id), data: "x".repeat(600_001) })).error).not.toBeNull();
    expect((await u.c.from("replay_clips").insert({ ...clip(u.id), title: "" })).error).not.toBeNull();
  });
});
