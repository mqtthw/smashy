// Invite credit: a player's personal invite link, and the count of players who joined through it.
// The rules live in the database (20270125920000_invite_credit.sql): nobody can write their own credit.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser, type TestUser } from "./helpers";

describe.skipIf(!hasDb)("invite credit", () => {
  const made: string[] = [];
  const codes: string[] = [];
  let inviter: TestUser;
  let other: TestUser;
  let wasInviteOnly = true;

  const mine = new Map<string, string>();
  /** The player's personal invite code (each player has one). */
  const personalCode = async (owner: string) => {
    const had = mine.get(owner);
    if (had) return had;
    const code = `TEST-${randomUUID().slice(0, 8).toUpperCase()}`;
    const { error } = await admin.from("invite_codes").insert({ code, created_by: owner, personal: true, max_uses: 1 });
    if (error) throw error;
    codes.push(code);
    mine.set(owner, code);
    return code;
  };
  /** A signed-in account with no profile and no invite yet (like someone new). */
  async function newcomer() {
    const email = `smashy-testdb-${randomUUID().slice(0, 8)}@example.com`;
    const password = `Test-${randomUUID()}-A1!`;
    const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    made.push(data.user!.id);
    await admin.from("private_profile_data").insert({ user_id: data.user!.id, date_of_birth: "1995-01-01" });
    const c = guest();
    await c.auth.signInWithPassword({ email, password });
    return { id: data.user!.id, c };
  }
  const makeProfile = (u: { id: string; c: ReturnType<typeof guest> }) =>
    u.c.from("profiles").insert({ id: u.id, tag: "Newcomer", handle: `new_${u.id.slice(0, 8)}`, games: ["melee"] });
  const invited = async (userId: string, as = guest()) => ((await as.rpc("profile_credits", { p_user: userId })).data as { invited?: number } | null)?.invited;
  const setInviteOnly = (on: boolean) => admin.from("app_settings").update({ invite_only: on }).eq("id", 1);

  beforeAll(async () => {
    wasInviteOnly = (await admin.from("app_settings").select("invite_only").eq("id", 1).single()).data?.invite_only ?? true;
    await setInviteOnly(false);
    inviter = await makeUser("Inviter");
    other = await makeUser("OtherInviter");
  });
  afterAll(async () => {
    for (const id of made) await admin.auth.admin.deleteUser(id);
    for (const code of codes) await admin.from("invite_codes").delete().eq("code", code);
    await setInviteOnly(wasInviteOnly);
    await cleanup();
  });

  it("credit arrives only once the new player has a profile, and only once per new player", async () => {
    const code = await personalCode(inviter.id);
    const second = await personalCode(other.id);
    expect(await invited(inviter.id)).toBe(0);

    const friend = await newcomer();
    expect((await friend.c.rpc("redeem_invite", { p_code: code })).error).toBeNull();
    expect(await invited(inviter.id)).toBe(0); // signed in, but no profile yet: an empty sign-up doesn't count
    expect((await makeProfile(friend)).error).toBeNull();
    expect(await invited(inviter.id)).toBe(1);

    // The same new player can't be credited again, to the same inviter or to someone else.
    await friend.c.rpc("redeem_invite", { p_code: code });
    await friend.c.rpc("redeem_invite", { p_code: second });
    expect(await invited(inviter.id)).toBe(1);
    expect(await invited(other.id)).toBe(0);

    // A personal link has no use limit (max_uses is 1 on this one): a second friend counts too.
    const friend2 = await newcomer();
    await friend2.c.rpc("redeem_invite", { p_code: code });
    expect((await makeProfile(friend2)).error).toBeNull();
    expect(await invited(inviter.id)).toBe(2);

    // A deleted account stops counting.
    await admin.auth.admin.deleteUser(friend2.id);
    expect(await invited(inviter.id)).toBe(1);
  });

  it("a player can't credit themself, and an existing player can't be 'invited'", async () => {
    const own = await personalCode(other.id);
    // One personal code per player.
    expect((await admin.from("invite_codes").insert({ code: "TEST-SECOND1", created_by: other.id, personal: true })).error?.code).toBe("23505");
    // Even with no invite on file, someone who already has a profile can't use a code.
    await admin.from("invite_redemptions").delete().in("user_id", [other.id, inviter.id]);
    await other.c.rpc("redeem_invite", { p_code: own });
    await inviter.c.rpc("redeem_invite", { p_code: own });
    const { data } = await admin.from("invite_redemptions").select("user_id").in("user_id", [other.id, inviter.id]);
    expect(data).toEqual([]);
    expect(await invited(other.id)).toBe(0);
  });

  it("nobody can write credit through the API", async () => {
    const code = await personalCode(inviter.id);
    const before = await invited(inviter.id);
    for (const c of [other.c, guest()]) {
      expect((await c.from("invite_redemptions").insert({ user_id: other.id, code })).error?.message ?? "").toMatch(/permission denied/);
      expect((await c.from("invite_codes").insert({ code: "TEST-MINE01", created_by: other.id, personal: true })).error?.message ?? "").toMatch(/permission denied/);
      expect((await c.from("invite_codes").update({ created_by: other.id }).eq("code", code)).error?.message ?? "").toMatch(/permission denied/);
    }
    expect(await invited(inviter.id)).toBe(before);
  });

  it("a personal link doesn't open the private beta", async () => {
    const code = await personalCode(inviter.id);
    await setInviteOnly(true);
    try {
      const u = await newcomer();
      expect((await u.c.rpc("redeem_invite", { p_code: code })).error).toBeNull();
      expect((await u.c.rpc("needs_invite")).data).toBe(true);
      expect((await makeProfile(u)).error?.message).toMatch(/invite-only/);
    } finally {
      await setInviteOnly(false);
    }
  });

  it("a teen's count is hidden from guests", async () => {
    const teen = await makeUser("TeenInviter", { teen: true });
    expect(await invited(teen.id)).toBeUndefined();
    expect(await invited(teen.id, other.c)).toBe(0);
  });
});
