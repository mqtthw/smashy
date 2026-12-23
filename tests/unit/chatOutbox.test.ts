// Messages that show the moment you send them (round 1625): the saved one always lands on the one on screen.
import { describe, expect, it } from "vitest";
import { mergeMessage, unsentText, withoutSent, type ShownMessage } from "../../src/lib/chatOutbox";
import { tryAction } from "../../src/lib/actionTry";

const msg = (id: string, body: string, more: Partial<ShownMessage> = {}): ShownMessage => ({
  id, senderId: "me", body, image: null, deleted: false, createdAt: "2026-12-23T12:00:00Z", replyTo: null, reactions: [], ...more,
});
const sending = (key: string, body: string, more: Partial<ShownMessage> = {}) => msg(key, body, { key, local: "sending", ...more });

describe("mergeMessage", () => {
  it("puts the server's answer over the copy it came from, keeping its key", () => {
    const out = mergeMessage([sending("a", "gg"), sending("b", "gg")], msg("1", "gg"), "me", { localKey: "b" });
    expect(out.map((m) => [m.id, m.key, m.local])).toEqual([["a", "a", "sending"], ["1", "b", undefined]]);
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
