// Reading chats (src/lib/messages.ts) and what sendMessage refuses, against a stand-in database.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Answer = { data?: unknown; error?: { code?: string; message: string } | null };
const db = vi.hoisted(() => ({ answers: {} as Record<string, unknown>, inserted: [] as unknown[] }));
const answer = (name: string): Answer => ({ data: null, error: null, ...(db.answers[name] as Answer | undefined) });

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/lib/imageSafety", () => ({ hasImageSafetyKey: () => false, checkImage: () => {}, blockedReason: () => null }));
vi.mock("@/lib/postImages", () => ({ processImage: () => {} }));
vi.mock("@/lib/limits", () => ({ overLimit: async () => false }));
vi.mock("@/lib/i18n/server", async () => {
  const { playEs } = await import("@/lib/i18n/sections/play.es");
  return { getT: async () => (key: string) => (playEs as Record<string, string>)[key] ?? key };
});
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client(), getUserId: async () => "me", getVerifiedUserId: async () => "me" }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ ...client(), storage: { from: () => ({ createSignedUrls: async () => ({ data: [] }) }) } }) }));

/** Every filter is accepted; the answer for the table (or function) comes back. */
function client() {
  const query = (name: string): unknown =>
    new Proxy({}, {
      get: (_, method) => {
        if (method === "then") return (done: (a: Answer) => unknown) => done(answer(name));
        return (...args: unknown[]) => {
          if (method === "insert") {
            db.inserted.push(args[0]);
            return query("inserted");
          }
          return query(name === "messages" && method === "in" ? "replied" : name);
        };
      },
    });
  return { from: query, rpc: query };
}

import { sendMessage } from "@/app/messages/actions";
import { getConversation, getNewerMessages, getOlderMessages, teenLeftDirectChat } from "@/lib/messages";

const CHAT = "00000000-0000-4000-8000-000000000001";
const row = (id: string, more: object = {}) => ({ id, sender_id: "them", body: "hey", image_path: null, image_width: null, image_height: null, deleted_at: null, created_at: "2026-12-23T12:00:00Z", reply_to_id: null, ...more });
const born = (yearsAgo: number) => `${new Date().getUTCFullYear() - yearsAgo}-01-01`;
const other = (status: string, kind = "direct") => ({ data: [{ user_id: "them", status, last_read_at: "2026-12-23T12:30:00Z", conversation: { kind } }] });

beforeEach(() => {
  db.answers = {};
  db.inserted = [];
});

describe("reading a chat", () => {
  it("says so when older or newer messages can't be read, instead of none", async () => {
    db.answers.messages = { error: { message: "timeout" } };
    await expect(getOlderMessages(CHAT, "2026-12-23T12:00:00Z")).rejects.toMatchObject({ message: "timeout" });
    await expect(getNewerMessages(CHAT, "2026-12-23T12:00:00Z")).rejects.toMatchObject({ message: "timeout" });
  });
  it("a catch-up that can't read the reactions fails instead of clearing them", async () => {
    db.answers.messages = { data: [row("1")] };
    db.answers.message_reactions = { error: { message: "timeout" } };
    await expect(getNewerMessages(CHAT, "2026-12-23T12:00:00Z")).rejects.toMatchObject({ message: "timeout" });
  });
  it("names a quoted photo or unsent message in the reader's language", async () => {
    db.answers.messages = { data: [row("1", { reply_to_id: "p" }), row("2", { reply_to_id: "u" }), row("3", { reply_to_id: "w" })] };
    db.answers.replied = { data: [row("p", { body: "", image_path: "x" }), row("u", { body: "", deleted_at: "2026-12-23T12:00:00Z" }), row("w")] };
    const { messages } = await getNewerMessages(CHAT, "2026-12-23T12:00:00Z");
    expect(messages.map((m) => m.replyTo?.snippet)).toEqual(["Foto", "Mensaje eliminado", "hey"]);
  });
  it("a catch-up says when they last read it, but not for a request or a group", async () => {
    db.answers.messages = { data: [] };
    const readAt = async (members: Answer) => {
      db.answers.conversation_members = members;
      return (await getNewerMessages(CHAT, "2026-12-23T12:00:00Z")).otherReadAt;
    };
    expect(await readAt(other("active"))).toBe("2026-12-23T12:30:00Z");
    expect(await readAt(other("request"))).toBeNull();
    expect(await readAt(other("active", "group"))).toBeNull();
  });
});

describe("a teen who deleted the chat", () => {
  const send = (body: string, photo = false) => {
    const fd = new FormData();
    fd.append("body", body);
    if (photo) fd.append("photo", new File(["x"], "photo.jpg", { type: "image/jpeg" }));
    return sendMessage(CHAT, fd);
  };
  const chat = (status: string, birthday: Answer, kind = "direct") => {
    db.answers.conversation_members = other(status, kind);
    db.answers.private_profile_data = birthday;
    db.answers.conversation_can_send = { data: true };
    db.answers.conversation_allows_photos = { data: true }; // what the database says once they've left
    db.answers.inserted = { data: { id: "00000000-0000-4000-8000-000000000009" } };
  };
  const NO_PHOTOS = "No se pueden enviar fotos en este chat.";

  it("still counts as a teen", async () => {
    chat("left", { data: { date_of_birth: born(15) } });
    expect(await teenLeftDirectChat(CHAT, "me")).toBe(true);
    chat("left", { data: null }); // no birthday on file
    expect(await teenLeftDirectChat(CHAT, "me")).toBe(true);
    chat("left", { data: { date_of_birth: born(30) } });
    expect(await teenLeftDirectChat(CHAT, "me")).toBe(false);
    chat("left", { data: { date_of_birth: born(15) } }, "group");
    expect(await teenLeftDirectChat(CHAT, "me")).toBe(false);
    chat("left", { error: { message: "timeout" } });
    expect(await teenLeftDirectChat(CHAT, "me")).toBeNull();
  });
  it("gets no photo and no contact info, but plain words go through", async () => {
    chat("left", { data: { date_of_birth: born(15) } });
    expect((await send("look", true)).error).toBe(NO_PHOTOS);
    expect((await send("text me 210-555-0142")).error).toMatch(/^Ese mensaje no está permitido/);
    expect(db.inserted).toHaveLength(0);
    expect((await send("gg today")).error).toBeUndefined();
    expect(db.inserted).toHaveLength(1);
  });
  it("nothing risky goes out when their age can't be checked", async () => {
    chat("left", { error: { message: "timeout" } });
    expect((await send("look", true)).error).toBe(NO_PHOTOS);
    expect((await send("smashy.gg")).error).toBeTruthy();
    expect(db.inserted).toHaveLength(0);
  });
  it("an adult who deleted the chat can still be sent a link", async () => {
    chat("left", { data: { date_of_birth: born(30) } });
    expect((await send("smashy.gg")).error).toBeUndefined();
    expect(db.inserted).toHaveLength(1);
  });
  it("the photo button stays away", async () => {
    const open = async (age: number) => {
      chat("left", { data: { date_of_birth: born(age) } });
      db.answers.conversations = { data: { id: CHAT, kind: "direct", title: null } };
      db.answers.messages = { data: [] };
      const member = (id: string, status: string) => ({ user_id: id, role: "member", status, last_read_at: "2026-12-23T12:00:00Z", muted: false, profile: { id, tag: id, handle: id, avatar_path: null } });
      db.answers.conversation_members = { data: [member("me", "active"), member("them", "left")] };
      return (await getConversation(CHAT, "me"))?.photosAllowed;
    };
    expect(await open(15)).toBe(false);
    expect(await open(30)).toBe(true);
  });
});
