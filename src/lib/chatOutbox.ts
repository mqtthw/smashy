// Your own message shows in the chat the moment you send it (round 1625), and turns into the saved one when the
// server answers. The saved one can also arrive over the live feed first: either way it takes the place of the one
// on screen, so nothing shows twice and nothing jumps.
import type { ChatMessage } from "./messages";

export type ShownMessage = ChatMessage & {
  key?: string; // stays the same when a sent message gets its real id, so its bubble isn't redrawn
  local?: "sending" | "failed"; // only on this screen so far
  error?: string; // why it didn't send
  fresh?: boolean; // arrived while you were looking
};

/** Adds a saved message where its time puts it: above anything newer, and above what hasn't gone out yet. */
function place(list: ShownMessage[], m: ShownMessage): ShownMessage[] {
  const when = Date.parse(m.createdAt); // the server and the browser write times differently
  const at = list.findIndex((x) => x.local || Date.parse(x.createdAt) > when);
  return at < 0 ? [...list, m] : [...list.slice(0, at), m, ...list.slice(at)];
}

/**
 * Puts a saved message into the list: over the same message, over the unsent copy it came from, or where its time
 * puts it. `newPhotoLink`: the photo's link on screen stopped working, so take the new one.
 */
export function mergeMessage(list: ShownMessage[], m: ChatMessage, viewerId: string, { localKey, fresh = false, newPhotoLink = false }: { localKey?: string; fresh?: boolean; newPhotoLink?: boolean } = {}): ShownMessage[] {
  let at = list.findIndex((x) => x.id === m.id);
  if (at < 0 && localKey) at = list.findIndex((x) => x.local && x.key === localKey);
  if (at < 0 && m.senderId === viewerId) {
    const same = (state: "sending" | "failed") => list.findIndex((x) => x.local === state && x.body === m.body && !x.image === !m.image);
    at = same("sending");
    // "Failed" can also mean the answer got lost on the way back: the message did arrive.
    if (at < 0) at = same("failed");
  }
  if (at < 0) return place(list, fresh ? { ...m, fresh } : m);
  const old = list[at];
  if (old.deleted) return list; // unsent stays unsent: this copy was read just before
  // Keep showing the photo that's already here instead of loading it again: its link is different each time it's read.
  const image = m.deleted ? null : m.image && old.image && !newPhotoLink ? { ...m.image, url: old.image.url } : m.image ?? old.image;
  const merged: ShownMessage = { ...m, image, replyTo: m.replyTo ?? old.replyTo, ...(old.key ? { key: old.key } : {}), ...(old.fresh ? { fresh: true } : {}) };
  // One you just sent had this device's clock until now, so it can belong higher up.
  if (old.local || Date.parse(old.createdAt) !== Date.parse(m.createdAt)) return place(list.filter((_, i) => i !== at), merged);
  return list.map((x, i) => (i === at ? merged : x));
}

const CATCH_UP_OVERLAP = 50;

/**
 * Where a chat's catch-up starts reading: some way back, not after the newest message it shows. One that was missed
 * can be older than one that arrived live, and recent ones can have been unsent or reacted to since.
 */
export function catchUpFrom(list: ShownMessage[]): string {
  const saved = list.filter((m) => !m.local);
  return saved.length > CATCH_UP_OVERLAP ? saved[saved.length - 1 - CATCH_UP_OVERLAP].createdAt : new Date(0).toISOString();
}

/** Merges a catch-up. `before` is what was shown when it started: a reaction you changed since then stays. */
export function mergeCaughtUp(list: ShownMessage[], rows: ChatMessage[], viewerId: string, before: ShownMessage[]): ShownMessage[] {
  const was = new Map(before.map((m) => [m.id, m.reactions]));
  return rows.reduce((cur, m) => {
    const now = cur.find((x) => x.id === m.id);
    return mergeMessage(cur, now && now.reactions !== was.get(m.id) ? { ...m, reactions: now.reactions } : m, viewerId);
  }, list);
}

/** The saved copy of a message that looked unsent, if it did arrive and only the answer was lost. */
export function findArrived(rows: ChatMessage[], shown: ShownMessage[], viewerId: string, sent: { text: string; photo: boolean }): ChatMessage | undefined {
  return rows.find((m) => m.senderId === viewerId && !m.deleted && m.body === sent.text && !!m.image === sent.photo && !shown.some((x) => x.id === m.id));
}

/** The later of two times ("Seen" never goes backwards). */
export function laterOf(a: string | null, b: string | null): string | null {
  if (!a || !b) return a ?? b;
  return Date.parse(b) > Date.parse(a) ? b : a;
}

/** What to keep in the message box for next time: anything not sent yet, then what's being typed. */
export function unsentText(list: ShownMessage[], text: string): string {
  return [...list.filter((m) => m.local).map((m) => m.body), text].filter((s) => s.trim()).join("\n");
}

/** The kept words, less a message that did go out after you left the chat. */
export function withoutSent(kept: string, sent: string): string {
  if (kept === sent) return "";
  return kept.startsWith(`${sent}\n`) ? kept.slice(sent.length + 1) : kept;
}

const PREFIX = "smashy.chatDraft.";
const keyOf = (viewerId: string, conversationId: string) => `${PREFIX}${viewerId}.${conversationId}`;

// Drafts live in this browser tab only (sessionStorage): private words shouldn't stay on a shared computer.
export function readDraft(viewerId: string, conversationId: string): string {
  try {
    return window.sessionStorage.getItem(keyOf(viewerId, conversationId)) ?? "";
  } catch {
    return ""; // storage is switched off
  }
}

export function saveDraft(viewerId: string, conversationId: string, text: string) {
  try {
    if (text) window.sessionStorage.setItem(keyOf(viewerId, conversationId), text);
    else window.sessionStorage.removeItem(keyOf(viewerId, conversationId));
  } catch {
    // storage is full or switched off: the draft just isn't kept
  }
}

/** On signing out: the next person on this device doesn't find them. */
export function clearDrafts() {
  try {
    for (const k of Object.keys(window.sessionStorage)) if (k.startsWith(PREFIX)) window.sessionStorage.removeItem(k);
  } catch {
    // nothing was kept
  }
}
