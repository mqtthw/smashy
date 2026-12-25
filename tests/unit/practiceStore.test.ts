// The practice plan's store (lib/practiceStore.ts): tabs telling each other, signing in and out without a reload, and
// saves that cross with another device's or lose their answer.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PracticeDoc } from "@/lib/practice";

type Row = { user_id: string; doc: unknown; updated_at: string; focuses?: string[]; remind_days?: number; remind_at?: string; timezone?: string };
type Answer = { data: unknown; error: { message: string } | null };

/** The account's side: one plan per member, and what the next writes should answer. */
const db = { user: null as string | null, plans: new Map<string, Row>(), logs: [] as { id: string; user_id: string }[], write: "ok" as "ok" | "lost" | "down", read: "ok" as "ok" | "down" };
// The database writes times out its own way.
const dbTime = (iso: string) => iso.replace("Z", "+00:00");

function from(table: string) {
  const eqs: Record<string, unknown> = {};
  let op: { kind: "select" | "update" | "upsert"; row?: Record<string, unknown> } = { kind: "select" };
  const run = (): Answer => {
    const down = { data: null, error: { message: "down" } };
    if (table !== "practice_plans") {
      if (op.kind === "select") return { data: [], error: null };
      return db.write === "ok" ? { data: [], error: null } : down;
    }
    if (op.kind === "select") return db.read === "down" ? down : { data: db.plans.get(eqs.user_id as string) ?? null, error: null };
    if (db.write === "down") return down;
    const id = (eqs.user_id ?? op.row!.user_id) as string;
    const old = db.plans.get(id);
    if (op.kind === "update" && (!old || (eqs.updated_at !== undefined && eqs.updated_at !== old.updated_at))) return { data: [], error: null };
    const row = { ...old, ...JSON.parse(JSON.stringify(op.row)), user_id: id } as Row;
    row.updated_at = dbTime(row.updated_at);
    db.plans.set(id, row);
    return db.write === "lost" ? down : { data: [{ updated_at: row.updated_at }], error: null };
  };
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    maybeSingle: () => q,
    eq: (k: string, v: unknown) => ((eqs[k] = v), q),
    update: (row: Record<string, unknown>) => ((op = { kind: "update", row }), q),
    upsert: (row: Record<string, unknown>) => ((op = { kind: "upsert", row }), q),
    then: (ok: (a: Answer) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
  };
  return q;
}
vi.mock("@/lib/supabase/lazy", () => ({
  maybeSignedIn: () => document.cookie.includes("-auth-token"),
  loadBrowserClient: async () => ({
    auth: { getUser: async () => ({ data: { user: db.user ? { id: db.user } : null } }), getSession: async () => ({ data: { session: db.user ? { user: { id: db.user } } : null } }) },
    from,
  }),
}));
// Read the store without drawing anything: "using" it subscribes, as a component does when it mounts.
vi.mock("react", () => ({ useSyncExternalStore: (subscribe: (l: () => void) => () => void, get: () => unknown) => (subscribe(() => {}), get()) }));

class FakeChannel {
  static open = new Set<FakeChannel>();
  static sent: { type: string; user?: string | null }[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor() {
    FakeChannel.open.add(this);
  }
  postMessage(m: { type: string }) {
    FakeChannel.sent.push(m);
  }
  close() {
    FakeChannel.open.delete(this);
  }
}
/** Another tab says something. */
const hear = (data: unknown) => FakeChannel.open.forEach((c) => c.onmessage?.({ data }));

const signIn = (user: string | null) => {
  db.user = user;
  document.cookie = user ? "sb-test-auth-token=x" : "";
};
const plan = (over: Partial<PracticeDoc> = {}) => ({ goals: [], routines: [], scratch: "", ...over });
const goal = (id: string, done = false) => ({ id, text: id, cue: "", link: "", done, created: "2026-12-01T00:00:00.000Z" });
const account = (user: string, doc: unknown, at = "2026-12-01T00:00:00+00:00") => db.plans.set(user, { user_id: user, doc, updated_at: at, focuses: [], remind_days: 0, remind_at: "18:00:00", timezone: "UTC" });
const saved = (user: string) => db.plans.get(user)!.doc as PracticeDoc;

type Store = typeof import("@/lib/practiceStore");
let store: Store;
/** Mounts something that uses the plan, and waits for it to be read. */
const open = async () => {
  store.usePractice();
  await store.ensureLoaded();
  return store.usePractice();
};
const settle = async () => {
  await vi.advanceTimersByTimeAsync(1000);
};

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00Z") });
  vi.resetModules();
  const kept = new Map<string, string>();
  const on = { addEventListener: () => {}, removeEventListener: () => {} };
  vi.stubGlobal("window", { ...on, BroadcastChannel: FakeChannel, localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } });
  vi.stubGlobal("document", { ...on, cookie: "", visibilityState: "visible" });
  vi.stubGlobal("BroadcastChannel", FakeChannel);
  FakeChannel.open.clear();
  FakeChannel.sent = [];
  db.plans.clear();
  db.write = db.read = "ok";
  signIn(null);
  store = await import("@/lib/practiceStore");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the open tabs", () => {
  it("a member's tab ignores a signed-out tab's plan, and an older one that doesn't say whose it is", async () => {
    signIn("ann");
    account("ann", plan({ scratch: "months of notes" }));
    await open();
    hear({ type: "doc", user: null, doc: plan({ scratch: "x" }) });
    hear({ type: "doc", doc: plan({ scratch: "x" }) });
    hear({ type: "doc", user: "bob", doc: plan({ scratch: "x" }) });
    hear({ type: "sessions", user: null, sessions: [{ id: "s1", startedAt: "2026-12-01T00:00:00.000Z", minutes: 5, routine: null, blocks: [], note: "" }] });
    expect(store.usePractice().doc.scratch).toBe("months of notes");
    expect(store.usePractice().sessions).toEqual([]);
    hear({ type: "doc", user: "ann", doc: plan({ scratch: "from my other tab" }) });
    expect(store.usePractice().doc.scratch).toBe("from my other tab");
  });
  it("says whose plan it is, and says nothing when the account couldn't be read", async () => {
    signIn("ann");
    account("ann", plan());
    await open();
    store.updateDoc((d) => ({ ...d, scratch: "a" }));
    expect(FakeChannel.sent.at(-1)).toMatchObject({ type: "doc", user: "ann" });

    vi.resetModules();
    store = await import("@/lib/practiceStore");
    db.read = "down";
    expect((await open()).saving).toBe("offline");
    FakeChannel.sent = [];
    store.updateDoc((d) => ({ ...d, scratch: "b" }));
    expect(FakeChannel.sent).toEqual([]);
  });
});

describe("signing in and out without a reload", () => {
  it("moves a guest's plan into the account they sign in to", async () => {
    await open();
    store.updateDoc((d) => ({ ...d, scratch: "made as a guest" }));
    signIn("ann");
    const s = await open();
    expect(s.userId).toBe("ann");
    expect(s.doc.scratch).toBe("made as a guest");
    expect(saved("ann").scratch).toBe("made as a guest");
  });
  it("forgets a member's plan when they sign out", async () => {
    signIn("ann");
    account("ann", plan({ scratch: "private" }));
    await open();
    signIn(null);
    const s = await open();
    expect(s).toMatchObject({ ready: true, userId: null });
    expect(s.doc.scratch).toBe("");
    expect(FakeChannel.open.size).toBe(1);
  });
  it("reads the new member's plan when someone else signs in", async () => {
    signIn("ann");
    account("ann", plan({ scratch: "ann's" }));
    account("bob", plan({ scratch: "bob's" }));
    await open();
    signIn("bob");
    const s = await open();
    expect(s.userId).toBe("bob");
    expect(s.doc.scratch).toBe("bob's");
  });
  it("doesn't read again and again when a login has expired", async () => {
    document.cookie = "sb-test-auth-token=old";
    const first = await open();
    expect(first).toMatchObject({ ready: true, userId: null });
    expect(await open()).toBe(first);
  });
  it("ignores a save that comes back after signing out", async () => {
    signIn("ann");
    account("ann", plan());
    await open();
    store.updateDoc((d) => ({ ...d, scratch: "late" }));
    vi.advanceTimersByTime(800); // the save is on its way
    signIn(null);
    await open();
    await settle();
    expect(store.usePractice()).toMatchObject({ userId: null, saving: "idle" });
    expect(store.usePractice().doc.scratch).toBe("");
  });
});

describe("saving", () => {
  beforeEach(async () => {
    signIn("ann");
    account("ann", plan({ goals: [goal("goal-1")] }));
    await open();
  });
  const flip = (d: PracticeDoc) => ({ ...d, goals: d.goals.map((g) => ({ ...g, done: !g.done })) });

  it("doesn't make an edit twice when only the answer was lost", async () => {
    db.write = "lost";
    store.updateDoc(flip);
    await settle();
    expect(store.usePractice().saving).toBe("error");
    db.write = "ok";
    store.updateDoc((d) => ({ ...d, scratch: "and this" }));
    await settle();
    expect(store.usePractice().saving).toBe("saved");
    expect(saved("ann").goals[0].done).toBe(true);
    expect(saved("ann").scratch).toBe("and this");
  });
  it("keeps an edit whose save failed when another device saved meanwhile", async () => {
    db.write = "down";
    store.updateDoc((d) => ({ ...d, scratch: "mine" }));
    await settle();
    db.write = "ok";
    account("ann", plan({ goals: [goal("goal-1"), goal("goal-2")] }), "2026-12-23T13:00:00+00:00");
    store.updateDoc((d) => ({ ...d }));
    await settle();
    expect(store.usePractice().saving).toBe("merged");
    expect(saved("ann").scratch).toBe("mine");
    expect(saved("ann").goals.map((g) => g.id)).toEqual(["goal-1", "goal-2"]);
  });
  it("keeps the edit for the next try when the newer copy can't be read", async () => {
    account("ann", plan({ goals: [goal("goal-1"), goal("goal-2")] }), "2026-12-23T13:00:00+00:00");
    db.read = "down";
    store.updateDoc((d) => ({ ...d, scratch: "mine" }));
    await settle();
    expect(store.usePractice().saving).toBe("error");
    db.read = "ok";
    store.updateDoc((d) => ({ ...d }));
    await settle();
    expect(saved("ann")).toMatchObject({ scratch: "mine" });
    expect(saved("ann").goals).toHaveLength(2);
  });
  it("saving a reminder doesn't let the next edit cover another device's plan", async () => {
    account("ann", plan({ goals: [goal("goal-1"), goal("goal-2")] }), "2026-12-23T13:00:00+00:00");
    expect(await store.saveRemind({ days: [1], at: "19:00", timezone: "UTC" })).toBe(true);
    store.updateDoc((d) => ({ ...d, goals: d.goals.map((g) => (g.id === "goal-1" ? { ...g, done: true } : g)) }));
    await settle();
    expect(saved("ann").goals.map((g) => [g.id, g.done])).toEqual([["goal-1", true], ["goal-2", false]]);
    expect(db.plans.get("ann")).toMatchObject({ remind_days: 2, remind_at: "19:00:00" });
  });
  it("saves a reminder before there is a plan, and the next edit after it", async () => {
    signIn("bob");
    await open();
    expect(await store.saveRemind({ days: [0], at: "19:00", timezone: "UTC" })).toBe(true);
    store.updateDoc((d) => ({ ...d, scratch: "first" }));
    await settle();
    expect(store.usePractice().saving).toBe("saved");
    expect(saved("bob").scratch).toBe("first");
  });
});
