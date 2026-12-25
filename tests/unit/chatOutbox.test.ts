// Messages that show the moment you send them (round 1625): the saved one always lands on the one on screen.
import { describe, expect, it } from "vitest";
import { catchUpFrom, findArrived, laterOf, mergeCaughtUp, mergeMessage, unsentText, withoutSent, type ShownMessage } from "../../src/lib/chatOutbox";
import { tryAction } from "../../src/lib/actionTry";

const msg = (id: string, body: string, more: Partial<ShownMessage> = {}): ShownMessage => ({
  id, senderId: "me", body, image: null, deleted: false, createdAt: "2026-12-23T12:00:00Z", replyTo: null, reactions: [], ...more,
});
const sending = (key: string, body: string, more: Partial<ShownMessage> = {}) => msg(key, body, { key, local: "sending", ...more });

describe("mergeMessage", () => {
  it("puts the server's answer over the copy it came from, keeping its key", () => {
    const out = mergeMessage([sending("a", "gg"), sending("b", "gg")], msg("1", "gg"), "me", { localKey: "b" });
    expect(out.map((m) => [m.id, m.key, m.local])).toEqual([["1", "b", undefined], ["a", "a", "sending"]]);
  });
  it("shows a message once when the live feed is faster than the answer", () => {
    const live = mergeMessage([sending("a", "gg")], msg("1", "gg"), "me", { fresh: true });
    const answered = mergeMessage(live, msg("1", "gg"), "me", { localKey: "a" });
    expect(answered).toHaveLength(1);
    expect(answered[0]).toMatchObject({ id: "1", key: "a" });
    expect(answered[0].local).toBeUndefined();
  });
  it("sending the same words twice ends as two messages", () => {
    let list = [sending("a", "gg"), sending("b", "gg")];
    list = mergeMessage(list, msg("1", "gg"), "me") as typeof list;
    list = mergeMessage(list, msg("1", "gg"), "me", { localKey: "a" }) as typeof list;
    list = mergeMessage(list, msg("2", "gg"), "me") as typeof list;
    expect(list.map((m) => m.id)).toEqual(["1", "2"]);
  });
  it("a message that looked failed but did arrive stops looking failed", () => {
    const out = mergeMessage([sending("a", "gg", { local: "failed", error: "x" })], msg("1", "gg"), "me");
    expect(out).toHaveLength(1);
    expect(out[0].local).toBeUndefined();
    expect(out[0].error).toBeUndefined();
  });
  it("someone else saying the same thing is their own message", () => {
    expect(mergeMessage([sending("a", "gg")], msg("1", "gg", { senderId: "them" }), "me", { fresh: true })).toHaveLength(2);
  });
  it("keeps the photo that's already on the device", () => {
    const photo = (url: string) => ({ url, width: 4, height: 3 });
    const out = mergeMessage([sending("a", "", { image: photo("blob:x") })], msg("1", "", { image: photo("https://x/y") }), "me", { localKey: "a" });
    expect(out[0].image?.url).toBe("blob:x");
  });
  const at = (minute: number) => `2026-12-23T12:${String(minute).padStart(2, "0")}:00.123456+00:00`; // as the database writes it
  const ids = (list: ShownMessage[]) => list.map((m) => m.id);
  it("puts a missed message above one that's still going out", () => {
    const list = [msg("1", "hey", { createdAt: at(1) }), sending("a", "omw", { createdAt: "2026-12-23T12:05:00.000Z" })];
    expect(ids(mergeMessage(list, msg("2", "pool 3", { senderId: "them", createdAt: at(4) }), "me"))).toEqual(["1", "2", "a"]);
  });
  it("puts a photo that took a moment to load above the text sent after it", () => {
    const list = [msg("2", "this one", { senderId: "them", createdAt: at(3) })];
    expect(ids(mergeMessage(list, msg("1", "", { senderId: "them", createdAt: at(2) }), "me", { fresh: true }))).toEqual(["1", "2"]);
  });
  it("moves a sent message to its saved time when this device's clock was wrong", () => {
    const list = [sending("a", "omw", { createdAt: "2026-12-23T11:00:00.000Z" }), msg("1", "pool 3", { senderId: "them", createdAt: at(1) })];
    const out = mergeMessage(list, msg("2", "omw", { createdAt: at(2) }), "me", { localKey: "a" });
    expect(out.map((m) => [m.id, m.key, m.local])).toEqual([["1", undefined, undefined], ["2", "a", undefined]]);
  });
  it("keeps a photo's working link, and takes the new one when it stopped working", () => {
    const photo = (url: string) => ({ url, width: 4, height: 3 });
    const list = [msg("1", "", { image: photo("https://x/old") })];
    expect(mergeMessage(list, msg("1", "", { image: photo("https://x/new") }), "me")[0].image?.url).toBe("https://x/old");
    expect(mergeMessage(list, msg("1", ""), "me")[0].image?.url).toBe("https://x/old"); // the link couldn't be made
    expect(mergeMessage(list, msg("1", "", { image: photo("https://x/new") }), "me", { newPhotoLink: true })[0].image?.url).toBe("https://x/new");
    expect(mergeMessage(list, msg("1", "", { deleted: true }), "me")[0].image).toBeNull();
  });
  it("an unsent message doesn't come back from an older copy", () => {
    expect(mergeMessage([msg("1", "", { deleted: true })], msg("1", "oops"), "me")[0]).toMatchObject({ deleted: true, body: "" });
  });
});

describe("catching up", () => {
  const at = (n: number) => new Date(Date.UTC(2026, 11, 23, 12, n)).toISOString();
  const them = (n: number, more: Partial<ShownMessage> = {}) => msg(`m${n}`, `text ${n}`, { senderId: "them", createdAt: at(n), ...more });
  const many = (n: number) => Array.from({ length: n }, (_, i) => them(i));
  it("reads a short or empty chat from the start, so its first message is included", () => {
    const start = "1970-01-01T00:00:00.000Z";
    expect(catchUpFrom([])).toBe(start);
    expect(catchUpFrom([sending("a", "gg")])).toBe(start);
    expect(catchUpFrom(many(50))).toBe(start);
  });
  it("reads a long chat from 50 messages back, not counting unsent ones", () => {
    expect(catchUpFrom([...many(80), sending("a", "gg")])).toBe(at(29)); // so 30 to 79 again
  });
  it("fills a hole, takes an unsent message away and brings reactions", () => {
    const before = [them(1), them(3)];
    const out = mergeCaughtUp(before, [them(1, { body: "", deleted: true }), them(2), them(3, { reactions: [{ emoji: "x", count: 1, mine: false }] })], "me", before);
    expect(out.map((m) => [m.id, m.deleted, m.reactions.length])).toEqual([["m1", true, 0], ["m2", false, 0], ["m3", false, 1]]);
  });
  it("keeps a reaction you added while it was loading", () => {
    const before = [them(1)];
    const now = [{ ...before[0], reactions: [{ emoji: "x", count: 1, mine: true }] }];
    expect(mergeCaughtUp(now, [them(1)], "me", before)[0].reactions).toHaveLength(1);
  });
});

describe("findArrived", () => {
  const rows = [msg("1", "station 4"), msg("2", "station 4", { senderId: "them" }), msg("3", "station 4", { image: { url: "https://x/y", width: 1, height: 1 } })];
  it("finds a message that was saved though its answer got lost", () => {
    expect(findArrived(rows, [], "me", { text: "station 4", photo: false })?.id).toBe("1");
    expect(findArrived(rows, [], "me", { text: "station 4", photo: true })?.id).toBe("3");
  });
  it("doesn't take one already on screen, or someone else's", () => {
    expect(findArrived(rows, [msg("1", "station 4")], "me", { text: "station 4", photo: false })).toBeUndefined();
    expect(findArrived(rows, [], "me", { text: "station 5", photo: false })).toBeUndefined();
  });
});

describe("laterOf", () => {
  it("picks the later time however it's written, or the only one", () => {
    expect(laterOf("2026-12-23T12:00:00.000Z", "2026-12-23T12:00:01.5+00:00")).toBe("2026-12-23T12:00:01.5+00:00");
    expect(laterOf("2026-12-23T12:00:02.000Z", "2026-12-23T12:00:01.5+00:00")).toBe("2026-12-23T12:00:02.000Z");
    expect(laterOf(null, "2026-12-23T12:00:00Z")).toBe("2026-12-23T12:00:00Z");
    expect(laterOf(null, null)).toBeNull();
  });
});

describe("unsentText", () => {
  it("keeps what hasn't gone out and what's in the box, not what was sent", () => {
    expect(unsentText([msg("1", "sent"), msg("a", "failed", { local: "failed" }), sending("b", "on its way")], "typing")).toBe("failed\non its way\ntyping");
    expect(unsentText([msg("1", "sent")], "  ")).toBe("");
  });
});

describe("withoutSent", () => {
  it("drops a message that went out after you left, and nothing else", () => {
    expect(withoutSent("gg", "gg")).toBe("");
    expect(withoutSent("gg\nnext", "gg")).toBe("next");
    expect(withoutSent("ggs all", "gg")).toBe("ggs all");
  });
});

describe("tryAction", () => {
  it("answers with the error, the offline line, or nothing", async () => {
    expect(await tryAction(async () => ({ error: "no" }), "offline")).toBe("no");
    expect(await tryAction(async () => {}, "offline")).toBeNull();
    expect(await tryAction(async () => { throw new Error("fetch failed"); }, "offline")).toBe("offline");
  });
  it("lets a redirect through", async () => {
    await expect(tryAction(async () => { throw Object.assign(new Error(), { digest: "NEXT_REDIRECT;push;/x" }); }, "offline")).rejects.toThrow();
  });
});
