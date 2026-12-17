import "server-only";
// The Smashy bot talking to Discord for the assistant (docs/persona/): reading #bug-reports and #feature-requests,
// posting drafts to #smashy-drafts and escalations to #smashy-escalations, replying in a channel. Uses the bot's
// token (DISCORD_BOT_TOKEN, a Vercel secret). Channels are found by name in the Smashy server, so no ids to set.

const API = "https://discord.com/api/v10";
/** The Smashy Discord server (SPEC round 457). */
export const SMASHY_GUILD = process.env.PERSONA_DISCORD_GUILD?.trim() || "1571626099115556864";

export const CHANNELS = {
  bugs: "bug-reports",
  features: "feature-requests",
  drafts: "smashy-drafts",
  escalations: "smashy-escalations",
} as const;

export type DiscordMessage = {
  id: string;
  channel_id: string;
  content: string;
  timestamp: string;
  author: { id: string; username: string; global_name?: string | null; bot?: boolean };
  attachments?: { url: string; filename: string }[];
  type?: number;
};

export const botReady = () => Boolean(process.env.DISCORD_BOT_TOKEN?.trim());

async function call<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) throw new Error("DISCORD_BOT_TOKEN is not set");
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json", "User-Agent": "DiscordBot (https://smashy.gg, 1)" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 429 && !retried) {
    const wait = Math.min(5, Number((await res.json().catch(() => ({})))?.retry_after ?? 1));
    await new Promise((r) => setTimeout(r, wait * 1000));
    return call<T>(method, path, body, true);
  }
  if (!res.ok) {
    const out = await res.json().catch(() => null);
    throw new Error(`Discord ${res.status}: ${String(out?.message ?? res.statusText).slice(0, 200)}`);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

let channelCache: { at: number; byName: Map<string, string> } | null = null;

/** A text channel's id in the Smashy server, by name (kept for 10 minutes). */
export async function channelId(name: string): Promise<string> {
  if (!channelCache || Date.now() - channelCache.at > 10 * 60_000) {
    const list = await call<{ id: string; name: string; type: number }[]>("GET", `/guilds/${SMASHY_GUILD}/channels`);
    channelCache = { at: Date.now(), byName: new Map(list.filter((c) => c.type === 0 || c.type === 5).map((c) => [c.name, c.id])) };
  }
  const id = channelCache.byName.get(name);
  if (!id) throw new Error(`The Smashy bot can't see a channel named #${name}`);
  return id;
}

export const messageLink = (channel: string, message: string) => `https://discord.com/channels/${SMASHY_GUILD}/${channel}/${message}`;

/** The newest messages in a channel (up to 50). */
export const readMessages = (channel: string) => call<DiscordMessage[]>("GET", `/channels/${channel}/messages?limit=50`);

export const postMessage = (channel: string, payload: object) => call<DiscordMessage>("POST", `/channels/${channel}/messages`, payload);

export const editMessage = (channel: string, message: string, payload: object) =>
  call<DiscordMessage>("PATCH", `/channels/${channel}/messages/${message}`, payload);

/** Replies to a message in its channel. The person is notified of the reply; nobody else is pinged. */
export const replyTo = (channel: string, message: string, content: string) =>
  postMessage(channel, {
    content: content.slice(0, 2000),
    message_reference: { message_id: message, fail_if_not_exists: false },
    allowed_mentions: { parse: [], replied_user: true },
  });
