"use client";
// Where the practice tool keeps things (docs/practice-tool-plan.md): in the account for members, on this device for
// guests. Everything runs in the browser against the member's own rows (the database only lets them see their own),
// so the practice pages stay plain static pages with no server time. Every open tab stays in step: the timer on a
// second monitor and the main page show the same plan.
import { useSyncExternalStore } from "react";
import { cleanDoc, cleanSession, docIsEmpty, EMPTY_DOC, LIMITS, maskToDays, reminderLine, type PracticeDoc, type PracticeSession } from "./practice";
import { loadBrowserClient, maybeSignedIn, type BrowserClient } from "./supabase/lazy";

export type Remind = { days: number[]; at: string; timezone: string };
export type PracticeState = {
  ready: boolean;
  userId: string | null;
  doc: PracticeDoc;
  sessions: PracticeSession[];
  remind: Remind;
  /** Round 1262's fixed focuses ("topic:neutral", "vs:fox"), until they become goals. */
  legacyFocuses: string[];
  /** "conflict": the plan was changed on another device, so this one reloaded it. "offline": the account couldn't be read, so nothing is saved (an empty copy must never replace the plan). */
  saving: "idle" | "saving" | "saved" | "error" | "conflict" | "offline" | "merged";
};

const DOC_KEY = "smashy.practice.doc";
const SESSIONS_KEY = "smashy.practice.sessions";
/** A member's edit not yet saved (the window closed first): put back on the next visit if the account hasn't changed since. */
const PENDING_KEY = "smashy.practice.pending";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (): string => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)));
const localZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

let state: PracticeState = { ready: false, userId: null, doc: EMPTY_DOC, sessions: [], remind: { days: [], at: "18:00", timezone: "UTC" }, legacyFocuses: [], saving: "idle" };
const listeners = new Set<() => void>();
const set = (patch: Partial<PracticeState>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
let client: BrowserClient | null = null;
let channel: BroadcastChannel | null = null;
let loading: Promise<void> | null = null;
/** The account row's updated_at when last read or saved: a save only lands if nobody saved in between. null = no row yet. */
let version: string | null = null;
/** False until the account has been read: no save may happen before that. */
let canSave = false;

function readLocal<T>(key: string, clean: (v: unknown) => T): T {
  try {
    return clean(JSON.parse(window.localStorage.getItem(key) ?? "null"));
  } catch {
    return clean(null);
  }
}
function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the plan still works for this visit */
  }
}
const cleanSessions = (v: unknown): PracticeSession[] =>
  (Array.isArray(v) ? v : []).map(cleanSession).filter((s): s is PracticeSession => s !== null).filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, LIMITS.sessions);

function tell(message: { type: "doc"; doc: PracticeDoc } | { type: "sessions"; sessions: PracticeSession[] } | { type: "remind"; remind: Remind }) {
  try {
    channel?.postMessage(message);
  } catch {
    /* no other tabs */
  }
}

/** Reads the plan once per page (the account or this device); later calls wait for the same read. */
export function ensureLoaded(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return (loading ??= start());
}

async function start() {
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("smashy-practice");
    channel.onmessage = (e: MessageEvent) => {
      const m = e.data as { type?: string; doc?: unknown; sessions?: unknown; remind?: Remind };
      if (m.type === "doc") set({ doc: cleanDoc(m.doc) });
      else if (m.type === "sessions") set({ sessions: cleanSessions(m.sessions) });
      else if (m.type === "remind" && m.remind) set({ remind: m.remind });
    };
  }
  const deviceDoc = readLocal(DOC_KEY, cleanDoc);
  const deviceSessions = readLocal(SESSIONS_KEY, cleanSessions);
  const zone = localZone();
  set({ doc: deviceDoc, sessions: deviceSessions, remind: { ...state.remind, timezone: zone } });

  let userId: string | null = null;
  if (maybeSignedIn()) {
    try {
      client = await loadBrowserClient();
      const { data } = await client.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }
  }
  if (!userId || !client) {
    set({ ready: true });
    return;
  }
  const [plan, log] = await Promise.all([
    client.from("practice_plans").select("doc, focuses, remind_days, remind_at, timezone, updated_at").eq("user_id", userId).maybeSingle(),
    client.from("practice_sessions").select("id, started_at, minutes, routine, blocks, note").eq("user_id", userId).order("started_at", { ascending: false }).limit(LIMITS.sessions),
  ]);
  if (plan.error || log.error) {
    // The account couldn't be read: keep this device's copy and say saving may not work, rather than a blank page.
    set({ ready: true, userId, saving: "offline" });
    return;
  }
  version = plan.data?.updated_at ?? null;
  canSave = true;
  let doc = cleanDoc(plan.data?.doc);
  const pending = readLocal(PENDING_KEY, (v) => v as { base?: string | null; doc?: unknown; user?: string } | null);
  const putBack = pending && pending.user === userId && (pending.base ?? null) === version ? cleanDoc(pending.doc) : null;
  // An edit being put back stays on this device until its save lands (saveOnce clears it), in case that save fails too (round 1625).
  if (!putBack) writeLocal(PENDING_KEY, null);
  let sessions = cleanSessions(log.data);
  set({
    userId,
    doc,
    sessions,
    legacyFocuses: docIsEmpty(doc) ? (plan.data?.focuses ?? []) : [],
    remind: { days: maskToDays(plan.data?.remind_days ?? 0), at: (plan.data?.remind_at ?? "18:00").slice(0, 5), timezone: plan.data?.timezone && plan.data.remind_days ? plan.data.timezone : zone },
  });
  // A plan made on this device before signing in moves into the account once (when the account has none yet).
  if (putBack) {
    doc = putBack;
    set({ doc });
    await saveDocNow();
  } else if (docIsEmpty(doc) && !docIsEmpty(deviceDoc)) {
    doc = deviceDoc;
    set({ doc });
    if (await saveDocNow()) writeLocal(DOC_KEY, null);
  }
  if (deviceSessions.length) {
    // Every device session, each with a fixed id, so a second tab doing the same (or a retry after a crash) adds
    // nothing twice, and the ids here match the account's for deleting.
    const moved = deviceSessions.map((s) => (UUID.test(s.id) ? s : { ...s, id: uuid() }));
    let ok = true;
    for (let i = 0; i < moved.length && ok; i += 100) {
      const rows = moved.slice(i, i + 100).map((s) => ({ id: s.id, user_id: userId, started_at: s.startedAt, minutes: s.minutes, routine: s.routine, blocks: s.blocks, note: s.note || null }));
      ok = !(await client.from("practice_sessions").upsert(rows, { onConflict: "id", ignoreDuplicates: true })).error;
    }
    if (ok) {
      writeLocal(SESSIONS_KEY, null);
      const known = new Set(sessions.map((s) => s.id));
      sessions = cleanSessions([...moved.filter((s) => !known.has(s.id)), ...sessions]);
      set({ sessions });
    }
  }
  set({ ready: true });
  // Coming back to the window: pick up changes made on another device (unless an edit here is still waiting).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
    // An edit whose save failed goes first: a plain refresh would put the other device's copy over it (round 1625).
    else if (!saveTimer) void (unsaved.length ? saveDocNow() : refresh());
  });
  window.addEventListener("pagehide", flush);
}

/** Reads the plan again from the account (another device may have changed it). */
async function refresh(force = false) {
  if (!client || !state.userId || !canSave) return;
  const { data, error } = await client.from("practice_plans").select("doc, updated_at").eq("user_id", state.userId).maybeSingle();
  if (error || !data || data.updated_at === version || (saveTimer && !force)) return;
  version = data.updated_at;
  const doc = cleanDoc(data.doc);
  set({ doc });
  tell({ type: "doc", doc });
}

let chain: Promise<boolean> = Promise.resolve(true);
/** This page's edits not yet in the account, as steps: replayed on another device's newer copy so neither is lost. */
let unsaved: ((d: PracticeDoc) => PracticeDoc)[] = [];
/** Saves the plan as it is now, after any save already under way (so saves land in order). */
function saveDocNow(): Promise<boolean> {
  chain = chain.then(saveOnce, saveOnce);
  return chain;
}
async function saveOnce(retry = true): Promise<boolean> {
  if (!client || !state.userId || !canSave) return false;
  set({ saving: "saving" });
  const doc = state.doc;
  const steps = unsaved.length;
  const row = { doc: { ...doc, remind: reminderLine(doc) }, updated_at: new Date().toISOString() };
  // Only over the copy this page last saw: if another device saved since, nothing changes here.
  const { data, error } = version
    ? await client.from("practice_plans").update(row).eq("user_id", state.userId).eq("updated_at", version).select("updated_at")
    : await client.from("practice_plans").upsert({ user_id: state.userId, ...row }, { onConflict: "user_id" }).select("updated_at");
  if (error) {
    set({ saving: "error" });
    return false;
  }
  if (!data.length) {
    // Changed on another device: take that copy, redo this page's edits on top of it, and save that.
    writeLocal(PENDING_KEY, null);
    await refresh(true);
    if (!retry || !unsaved.length) {
      unsaved = [];
      set({ saving: "conflict" });
      return false;
    }
    let merged = state.doc;
    for (const step of unsaved) merged = cleanDoc(step(merged));
    set({ doc: merged });
    tell({ type: "doc", doc: merged });
    const ok = await saveOnce(false);
    set({ saving: ok ? "merged" : "conflict" });
    return ok;
  }
  unsaved.splice(0, steps);
  version = data[0].updated_at;
  if (state.doc === doc) writeLocal(PENDING_KEY, null);
  set({ saving: "saved" });
  return true;
}
/** Saves a waiting edit straight away (the window is closing or hidden). */
function flush() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  void saveDocNow();
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
/** Changes the plan here and in every open tab; saved to the account (after a short pause) or to this device. */
export function updateDoc(change: (d: PracticeDoc) => PracticeDoc) {
  const doc = cleanDoc(change(state.doc));
  if (state.userId && canSave) unsaved.push(change);
  set({ doc });
  tell({ type: "doc", doc });
  if (!state.userId) {
    writeLocal(DOC_KEY, doc);
    return;
  }
  if (!canSave) return; // the account couldn't be read: keep the edit on screen only
  writeLocal(PENDING_KEY, { user: state.userId, base: version, doc });
  set({ saving: "saving" });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void saveDocNow();
  }, 800);
}

/** Adds a finished session to the log. */
export async function logSession(session: PracticeSession): Promise<boolean> {
  const clean = cleanSession(session);
  if (!clean) return false;
  if (!UUID.test(clean.id)) clean.id = uuid();
  if (state.sessions.some((s) => s.id === clean.id)) return true; // already saved (a double click)
  if (state.userId && client) {
    const { error } = await client
      .from("practice_sessions")
      .upsert({ id: clean.id, user_id: state.userId, started_at: clean.startedAt, minutes: clean.minutes, routine: clean.routine, blocks: clean.blocks, note: clean.note || null }, { onConflict: "id", ignoreDuplicates: true });
    if (error) return false;
  }
  const sessions = cleanSessions([clean, ...state.sessions]);
  set({ sessions });
  tell({ type: "sessions", sessions });
  if (!state.userId) writeLocal(SESSIONS_KEY, sessions);
  return true;
}

/** Adds sessions from a backup file; ones already in the log (same id) are skipped. */
export async function importSessions(list: PracticeSession[]): Promise<boolean> {
  const known = new Set(state.sessions.map((s) => s.id));
  const fresh = list.map((s) => (UUID.test(s.id) ? s : { ...s, id: uuid() })).filter((s) => !known.has(s.id));
  if (!fresh.length) return true;
  if (state.userId && client) {
    for (let i = 0; i < fresh.length; i += 100) {
      const rows = fresh.slice(i, i + 100).map((s) => ({ id: s.id, user_id: state.userId!, started_at: s.startedAt, minutes: s.minutes, routine: s.routine, blocks: s.blocks, note: s.note || null }));
      if ((await client.from("practice_sessions").upsert(rows, { onConflict: "id", ignoreDuplicates: true })).error) return false;
    }
  }
  const sessions = cleanSessions([...fresh, ...state.sessions]);
  set({ sessions });
  tell({ type: "sessions", sessions });
  if (!state.userId) writeLocal(SESSIONS_KEY, sessions);
  return true;
}

export async function deleteSession(id: string): Promise<boolean> {
  if (state.userId && client) {
    const { error } = await client.from("practice_sessions").delete().eq("id", id).eq("user_id", state.userId);
    if (error) return false;
  }
  const sessions = state.sessions.filter((s) => s.id !== id);
  set({ sessions });
  tell({ type: "sessions", sessions });
  if (!state.userId) writeLocal(SESSIONS_KEY, sessions);
  return true;
}

/** Saves the daily reminder (members only): which weekdays (0 = Sunday), at what local time, in this time zone. */
export async function saveRemind(remind: Remind): Promise<boolean> {
  if (!client || !state.userId || !canSave) return false;
  flush();
  await chain;
  const mask = remind.days.reduce((m, d) => m | (1 << d), 0);
  const fields = { remind_days: mask, remind_at: `${remind.at}:00`, timezone: remind.timezone, updated_at: new Date().toISOString() };
  // The reminder alone (the plan itself is saved on its own, and only over the copy this page saw).
  const { data, error } = version
    ? await client.from("practice_plans").update(fields).eq("user_id", state.userId).select("updated_at")
    : await client.from("practice_plans").upsert({ user_id: state.userId, doc: { ...state.doc, remind: reminderLine(state.doc) }, ...fields }, { onConflict: "user_id" }).select("updated_at");
  if (error || !data.length) return false;
  version = data[0].updated_at;
  // An edit still waiting (its save failed) now belongs on top of this newer row, or the next visit would drop it (round 1625).
  if (unsaved.length) writeLocal(PENDING_KEY, { user: state.userId, base: version, doc: state.doc });
  set({ remind });
  tell({ type: "remind", remind });
  return true;
}

/** Round 1262's focuses have become goals: forget them. */
export function clearLegacy() {
  set({ legacyFocuses: [] });
  // The old focuses column too, so they can't come back as goals if the plan is ever emptied.
  if (client && state.userId && canSave) void client.from("practice_plans").update({ focuses: [] }).eq("user_id", state.userId).then(() => undefined);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  void ensureLoaded();
  return () => listeners.delete(l);
};
const SERVER_STATE = state;
export function usePractice(): PracticeState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}
