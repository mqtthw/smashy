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

/** Puts a saved message into the list: over the same message, over the unsent copy it came from, or at the end. */
export function mergeMessage(list: ShownMessage[], m: ChatMessage, viewerId: string, { localKey, fresh = false }: { localKey?: string; fresh?: boolean } = {}): ShownMessage[] {
  let at = list.findIndex((x) => x.id === m.id);
  if (at < 0 && localKey) at = list.findIndex((x) => x.local && x.key === localKey);
  if (at < 0 && m.senderId === viewerId) {
    const same = (state: "sending" | "failed") => list.findIndex((x) => x.local === state && x.body === m.body && !x.image === !m.image);
    at = same("sending");
    // "Failed" can also mean the answer got lost on the way back: the message did arrive.
    if (at < 0) at = same("failed");
  }
  if (at < 0) return [...list, fresh ? { ...m, fresh } : m];
  const old = list[at];
  // Keep showing the photo that's already on this device instead of loading it again.
  const image = m.image && old.image?.url.startsWith("blob:") ? { ...m.image, url: old.image.url } : m.image;
  return list.map((x, i) => (i === at ? { ...m, image, ...(old.key ? { key: old.key } : {}), ...(old.fresh ? { fresh: true } : {}) } : x));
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
