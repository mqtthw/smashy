// Walk-ins can claim their result (round 1655): who can ask, who can say yes, and what linking changes.
import { afterAll, describe, expect, it } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser } from "./helpers";

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const link = (ev: string, person: string, by: string, also: string[] = []) => admin.rpc("host_link_walk_in", { ev, person, by_user: by, also });

describe.skipIf(!hasDb)("walk-in claims", () => {
  afterAll(cleanup);

  it("takes one request per member, for a walk-in of a singles event they aren't in", async () => {
    const [host, a, b, entered] = await Promise.all([makeUser("WcHost"), makeUser("WcAda"), makeUser("WcBen"), makeUser("WcIn")]);
    const { data: ev } = await host.c.from("hosted_events").insert({ host_id: host.id, name: "Claim test", game: "melee", starts_at: inHours(48) }).select("id").single();
    const marco = (await host.c.rpc("host_add_guest", { ev: ev!.id, guest_tag: "Marco" })).data as string;
    const polo = (await host.c.rpc("host_add_guest", { ev: ev!.id, guest_tag: "Polo" })).data as string;
    expect((await entered.c.rpc("join_hosted_event", { ev: ev!.id })).error).toBeNull();

    // Signed-in members only; not someone already in it; the walk-in has to be in this event.
    expect((await guest().rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).error).not.toBeNull();
    expect((await entered.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).error?.message).toMatch(/already in/);
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: host.id })).error?.message).toMatch(/isn't in this event/);

    // A new request says true; the same one again says false; another name replaces it.
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).data).toBe(true);
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).data).toBe(false);
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: polo })).data).toBe(true);
    expect((await admin.from("hosted_claims").select("user_id, guest_id").eq("event_id", ev!.id)).data).toEqual([{ user_id: a.id, guest_id: polo }]);

    // Nobody reads or writes the table directly.
    expect((await a.c.from("hosted_claims").select("guest_id").eq("event_id", ev!.id)).data ?? []).toEqual([]);
    expect((await a.c.from("hosted_claims").insert({ event_id: ev!.id, user_id: a.id, guest_id: marco })).error).not.toBeNull();
    expect((await host.c.from("hosted_claims").select("guest_id").eq("event_id", ev!.id)).data ?? []).toEqual([]);

    // Only the people running it say no; the member can take their own back.
    expect((await b.c.rpc("host_decline_claim", { ev: ev!.id, person: a.id })).error?.message).toMatch(/Only the host/);
    expect((await host.c.rpc("host_decline_claim", { ev: ev!.id, person: a.id })).error).toBeNull();
    expect((await admin.from("hosted_claims").select("user_id").eq("event_id", ev!.id)).data).toEqual([]);
    expect((await b.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).data).toBe(true);
    expect((await b.c.rpc("cancel_hosted_claim", { ev: ev!.id })).error).toBeNull();
    expect((await admin.from("hosted_claims").select("user_id").eq("event_id", ev!.id)).data).toEqual([]);

    // Getting in another way drops the request: the host isn't asked about a player who's already in.
    expect((await b.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: polo })).data).toBe(true);
    expect((await b.c.rpc("join_hosted_event", { ev: ev!.id })).error).toBeNull();
    expect((await admin.from("hosted_claims").select("user_id").eq("event_id", ev!.id)).data).toEqual([]);
    expect((await b.c.rpc("leave_hosted_event", { ev: ev!.id })).error).toBeNull();

    // Someone the host blocked can't ask; neither can anyone for a canceled event.
    await host.c.from("blocks").insert({ blocker_id: host.id, blocked_id: b.id });
    expect((await b.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).error?.message).toMatch(/can't join/);
    await admin.from("hosted_events").update({ status: "canceled" }).eq("id", ev!.id);
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).error?.message).toMatch(/isn't available/);
  });

  it("links only through the server, with the member's request and someone who runs the event", async () => {
    const [host, a, other] = await Promise.all([makeUser("WcHost2"), makeUser("WcCy"), makeUser("WcDee")]);
    const { data: ev } = await host.c.from("hosted_events").insert({ host_id: host.id, name: "Link rules", game: "melee", starts_at: inHours(48) }).select("id").single();
    const marco = (await host.c.rpc("host_add_guest", { ev: ev!.id, guest_tag: "Marco" })).data as string;

    // Members can't call it at all, not even the host.
    expect((await host.c.rpc("host_link_walk_in", { ev: ev!.id, person: a.id, by_user: host.id, also: [] })).error).not.toBeNull();
    // No request from that member: refused. Not someone who runs it: refused.
    expect((await link(ev!.id, a.id, host.id)).error?.message).toMatch(/request is gone/);
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).data).toBe(true);
    expect((await link(ev!.id, a.id, other.id)).error?.message).toMatch(/Only the host/);
    expect((await admin.from("hosted_guests").select("id").eq("id", marco)).data).toHaveLength(1);

    // A co-TO can say yes.
    expect((await host.c.rpc("host_add_cohost", { ev: ev!.id, person: other.id })).error).toBeNull();
    const done = await link(ev!.id, a.id, other.id);
    expect(done.error).toBeNull();
    expect(done.data).toEqual([ev!.id]);
    expect((await admin.from("hosted_guests").select("id").eq("id", marco)).data).toEqual([]);
    expect((await admin.from("hosted_entrants").select("user_id").eq("event_id", ev!.id)).data).toEqual([{ user_id: a.id }]);
    // Linked once: asking again is "already in".
    expect((await link(ev!.id, a.id, host.id)).error?.message).toMatch(/request is gone/);
  });

  it("makes the walk-in's entry the member's: seed, check-in, placement, sets and the paid tick", async () => {
    const [host, a, b, rival] = await Promise.all([makeUser("WcHost3"), makeUser("WcEve"), makeUser("WcFay"), makeUser("WcGus")]);
    const { data: ev } = await host.c.from("hosted_events").insert({ host_id: host.id, name: "Link result", game: "melee", starts_at: inHours(48) }).select("id").single();
    const marco = (await host.c.rpc("host_add_guest", { ev: ev!.id, guest_tag: "Marco" })).data as string;
    const polo = (await host.c.rpc("host_add_guest", { ev: ev!.id, guest_tag: "Polo" })).data as string;
    expect((await rival.c.rpc("join_hosted_event", { ev: ev!.id })).error).toBeNull();
    expect((await host.c.rpc("host_set_seeds", { ev: ev!.id, ordered: [rival.id, marco, polo] })).error).toBeNull();
    // A finished bracket: Marco beat Polo, then lost to the member.
    const walkedIn = (await admin.from("hosted_guests").select("seed, checked_in_at, created_at").eq("id", marco).single()).data!;
    await admin.from("hosted_guests").update({ placement: 2 }).eq("id", marco);
    await admin.from("hosted_paid").insert({ event_id: ev!.id, entry_id: marco, marked_by: host.id });
    const { data: sets, error: setsError } = await admin
      .from("hosted_sets")
      .insert([
        { event_id: ev!.id, bracket: "W", round: 1, idx: 0, state: "done", p1_id: marco, p2_id: polo, p1_score: 2, p2_score: 0, winner: 1 },
        { event_id: ev!.id, bracket: "W", round: 2, idx: 0, state: "done", p1_id: rival.id, p2_id: marco, p1_score: 2, p2_score: 1, winner: 1 },
      ])
      .select("id, round");
    expect(setsError).toBeNull();
    await admin.from("hosted_events").update({ status: "completed" }).eq("id", ev!.id);

    // Two members ask for the same walk-in; the host picks one.
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).data).toBe(true);
    expect((await b.c.rpc("claim_hosted_walk_in", { ev: ev!.id, guest: marco })).data).toBe(true);
    expect((await link(ev!.id, a.id, host.id)).error).toBeNull();

    const { data: entry } = await admin.from("hosted_entrants").select("seed, checked_in_at, created_at, placement").eq("event_id", ev!.id).eq("user_id", a.id).single();
    expect(entry).toEqual({ seed: 2, checked_in_at: walkedIn.checked_in_at, created_at: walkedIn.created_at, placement: 2 });
    expect(walkedIn.seed).toBe(2);
    const { data: after } = await admin.from("hosted_sets").select("round, p1_id, p2_id, winner, p1_score, p2_score").eq("event_id", ev!.id).order("round");
    expect(after).toEqual([
      { round: 1, p1_id: a.id, p2_id: polo, winner: 1, p1_score: 2, p2_score: 0 },
      { round: 2, p1_id: rival.id, p2_id: a.id, winner: 1, p1_score: 2, p2_score: 1 },
    ]);
    expect(sets).toHaveLength(2);
    expect((await admin.from("hosted_paid").select("entry_id").eq("event_id", ev!.id)).data).toEqual([{ entry_id: a.id }]);
    // The walk-in is gone, and so is the other member's request for it. The other walk-in is untouched.
    expect((await admin.from("hosted_guests").select("id").eq("event_id", ev!.id)).data).toEqual([{ id: polo }]);
    expect((await admin.from("hosted_claims").select("user_id").eq("event_id", ev!.id)).data).toEqual([]);
    // It's on their profile like any result (read as a signed-out visitor).
    const { data: mine } = await guest().from("hosted_entrants").select("placement, event:hosted_events!inner ( name )").eq("user_id", a.id).not("placement", "is", null);
    expect(mine).toEqual([{ placement: 2, event: { name: "Link result" } }]);
    // Someone already in the bracket can't be given a second entry.
    await admin.from("hosted_claims").insert({ event_id: ev!.id, user_id: rival.id, guest_id: polo });
    expect((await link(ev!.id, rival.id, host.id)).error?.message).toMatch(/already in this bracket/);
    expect((await admin.from("hosted_guests").select("id").eq("id", polo)).data).toHaveLength(1);
  });

  it("links the same name in the event's other brackets, only the ones it's told to", async () => {
    const [host, a] = await Promise.all([makeUser("WcHost4"), makeUser("WcHal")]);
    const { data: main } = await host.c.from("hosted_events").insert({ host_id: host.id, name: "Family", game: "melee", starts_at: inHours(48) }).select("id").single();
    const extra = async (name: string) =>
      (await host.c.from("hosted_events").insert({ host_id: host.id, name: `Family: ${name}`, bracket_name: name, parent_id: main!.id, game: "melee", starts_at: inHours(48) }).select("id").single()).data!.id as string;
    const [redemption, side] = [await extra("Redemption"), await extra("Side")];
    const inMain = (await host.c.rpc("host_add_guest", { ev: main!.id, guest_tag: "Marco" })).data as string;
    const inRedemption = (await host.c.rpc("host_add_guest", { ev: redemption, guest_tag: " marco " })).data as string;
    const inSide = (await host.c.rpc("host_add_guest", { ev: side, guest_tag: "MARCO" })).data as string;
    const { data: other } = await host.c.from("hosted_events").insert({ host_id: host.id, name: "Another event", game: "melee", starts_at: inHours(48) }).select("id").single();
    const elsewhere = (await host.c.rpc("host_add_guest", { ev: other!.id, guest_tag: "Marco" })).data as string;

    // Asked in the Redemption bracket; the server names the main bracket and (wrongly) another event too.
    expect((await a.c.rpc("claim_hosted_walk_in", { ev: redemption, guest: inRedemption })).data).toBe(true);
    const done = await link(redemption, a.id, host.id, [main!.id, other!.id]);
    expect(done.error).toBeNull();
    expect([...(done.data as string[])].sort()).toEqual([main!.id, redemption].sort());
    expect((await admin.from("hosted_guests").select("id").in("id", [inMain, inRedemption])).data).toEqual([]);
    // Not named: left alone. Another event: never.
    expect((await admin.from("hosted_guests").select("id").in("id", [inSide, elsewhere]).order("id")).data).toHaveLength(2);
    expect(((await admin.from("hosted_entrants").select("event_id").eq("user_id", a.id)).data ?? []).map((r) => r.event_id).sort()).toEqual([main!.id, redemption].sort());
  });
});
