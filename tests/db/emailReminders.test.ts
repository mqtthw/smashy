// The optional emails (round 1697): the table is closed to members, one email a day at most, marked so it's never sent
// twice, tried again after a failure, and the stop link works without signing in.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser } from "./helpers";

vi.mock("server-only", () => ({}));
const THU = Date.UTC(2027, 0, 15, 1) / 1000;
const local = { id: "1", slug: "austin-local", name: "Austin Local", city: "Austin", venueName: null, startAt: THU, endAt: null, timezone: "America/Chicago", events: [{ id: 1, name: "Melee Singles", game: "melee", startAt: THU, numEntrants: 20 }] };
vi.mock("@/lib/events", () => ({ getRegionEvents: async () => ({ tournaments: [local], expected: [] }), getExpectedWeekly: async () => null, readWeekAhead: async () => null, refreshRegionIfStale: async () => {} }));
vi.mock("@/lib/startgg", () => ({ getTournament: async (slug: string) => (slug === "austin-local" ? local : null) }));
const { sendLocalEmails } = await import("@/lib/localEmailRun");
const { startEmails, stopEmails } = await import("@/lib/emailReminders");

const MONDAY = new Date("2027-01-11T11:00:00Z");
const WEDNESDAY = new Date("2027-01-13T11:00:00Z");

describe.skipIf(!hasDb)("reminder emails", () => {
  beforeAll(() => vi.stubEnv("RESEND_API_KEY", "test-key"));
  afterAll(async () => { vi.unstubAllEnvs(); await cleanup(); });

  it("keeps who asked, and their stop keys, closed to everyone but the server", async () => {
    const me = await makeUser("EmClosed");
    await startEmails(me.id);
    await startEmails(me.id); // twice is fine
    for (const who of [me.c, guest()]) {
      expect((await who.from("email_reminders").select("token")).data ?? []).toEqual([]);
      expect((await who.from("email_reminders").insert({ user_id: me.id })).error).not.toBeNull();
      expect((await who.from("email_reminders").delete().eq("user_id", me.id).select("user_id")).data ?? []).toEqual([]);
    }
    expect((await admin.from("email_reminders").select("user_id").eq("user_id", me.id)).data).toHaveLength(1);
  });

  it("sends the week once, the reminder once, nothing to who didn't ask, and stops by the link", async () => {
    const [asked, quiet] = await Promise.all([makeUser("EmAsked", { city: "Austin" }), makeUser("EmQuiet", { city: "Austin" })]);
    await admin.from("profiles").update({ region: "US-TX" }).in("id", [asked.id, quiet.id]);
    await startEmails(asked.id);
    const sent: { subject: string; to: string[]; headers: Record<string, string> }[] = [];
    let status = 500;
    const fetcher = (async (_: string, init: RequestInit) => (sent.push(JSON.parse(String(init.body))), new Response("{}", { status }))) as unknown as typeof fetch;
    const run = (now: Date) => sendLocalEmails({ now, fetcher, onlyUserIds: [asked.id, quiet.id] });

    expect(await run(MONDAY)).toMatchObject({ weekly: 0, failed: 1 }); // the mail service is down
    status = 200;
    expect(await run(MONDAY)).toMatchObject({ weekly: 1, failed: 0 });
    expect(await run(MONDAY)).toMatchObject({ weekly: 0, reminders: 0 });
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toBe("Your local is Thursday: Austin Local");
    expect(sent[1].headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");

    await admin.from("event_rsvps").insert([asked.id, quiet.id].map((user_id) => ({ user_id, event_kind: "tournament", event_ref: "austin-local", event_name: "Austin Local", starts_at: new Date(THU * 1000).toISOString() })));
    expect(await run(WEDNESDAY)).toMatchObject({ reminders: 1, weekly: 0 });
    expect(await run(WEDNESDAY)).toMatchObject({ reminders: 0, weekly: 0 });
    expect(sent.at(-1)!.subject).toBe("Austin Local is Thursday");
    expect(new Set(sent.flatMap((m) => m.to)).size).toBe(1);

    const token = new URL(sent[1].headers["List-Unsubscribe"].slice(1, -1)).searchParams.get("t")!;
    await stopEmails({ token });
    expect((await admin.from("email_reminders").select("user_id").eq("user_id", asked.id)).data).toEqual([]);
  });
});
