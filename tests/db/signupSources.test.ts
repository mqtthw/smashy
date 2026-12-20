// Where a new account came from (20270125960000_signup_sources.sql): written once by the new player's own
// sign-in, only while the account is new, and readable by nobody but the server.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, guest, hasDb } from "./helpers";

describe.skipIf(!hasDb)("signup sources", () => {
  const made: string[] = [];
  /** A signed-in account with no profile yet (like someone new). */
  async function newcomer() {
    const email = `smashy-testdb-${randomUUID().slice(0, 8)}@example.com`;
    const password = `Test-${randomUUID()}-A1!`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    made.push(data.user!.id);
    const c = guest();
    await c.auth.signInWithPassword({ email, password });
    return { id: data.user!.id, c };
  }
  const row = async (id: string) => (await admin.from("signup_sources").select("referrer, utm_source, landing, app").eq("user_id", id).maybeSingle()).data;

  afterAll(async () => {
    for (const id of made) await admin.auth.admin.deleteUser(id);
  });

  it("keeps a new account's first answer, tidied, and never a second one", async () => {
    const u = await newcomer();
    const { error } = await u.c.rpc("record_signup_source", { p_referrer: " Reddit.com ", p_utm: "Launch-Post", p_landing: "/arcade", p_app: "windows" });
    expect(error).toBeNull();
    expect(await row(u.id)).toEqual({ referrer: "reddit.com", utm_source: "launch-post", landing: "/arcade", app: null });
    await u.c.rpc("record_signup_source", { p_referrer: "other.example", p_utm: "", p_landing: "/", p_app: "ios" });
    expect((await row(u.id))?.referrer).toBe("reddit.com");
  });

  it("records a direct visit as an empty row, and cuts over-long text", async () => {
    const u = await newcomer();
    await u.c.rpc("record_signup_source", { p_referrer: "", p_utm: "", p_landing: `/${"x".repeat(300)}`, p_app: "android" });
    const r = await row(u.id);
    expect(r?.referrer).toBeNull();
    expect(r?.utm_source).toBeNull();
    expect(r?.landing?.length).toBe(120);
    expect(r?.app).toBe("android");
  });

  // (The "only while the account is under a day old" rule can't be tested from here: nothing outside the
  // database can change an account's creation time. It was checked by hand when the migration was applied.)
  it("refuses a guest", async () => {
    const { error } = await guest().rpc("record_signup_source", { p_referrer: "reddit.com", p_utm: "", p_landing: "/", p_app: "" });
    expect(error).not.toBeNull();
  });

  it("can't be read or written directly by a player", async () => {
    const u = await newcomer();
    await u.c.rpc("record_signup_source", { p_referrer: "reddit.com", p_utm: "", p_landing: "/", p_app: "" });
    const read = await u.c.from("signup_sources").select("user_id");
    expect(read.data ?? []).toEqual([]);
    const write = await u.c.from("signup_sources").insert({ user_id: u.id, referrer: "mine.example" });
    expect(write.error).not.toBeNull();
    expect((await guest().from("signup_sources").select("user_id")).data ?? []).toEqual([]);
  });

  it("goes when the account is deleted", async () => {
    const u = await newcomer();
    await u.c.rpc("record_signup_source", { p_referrer: "reddit.com", p_utm: "", p_landing: "/", p_app: "" });
    expect(await row(u.id)).not.toBeNull();
    await admin.auth.admin.deleteUser(u.id);
    made.splice(made.indexOf(u.id), 1);
    expect(await row(u.id)).toBeNull();
  });
});
