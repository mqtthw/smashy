// Tells Discord which commands the bot has (round 1690), once a day from the daily job, so a new command shows up by
// itself after the release that answers it. Sending the same list again changes nothing.
import "server-only";
import { COMMANDS } from "../../scripts/discord-commands-list.mjs";

export type Registered = "not live" | "not set up" | { commands: number };

export async function registerCommands(): Promise<Registered> {
  if (process.env.VERCEL_ENV !== "production") return "not live";
  const app = process.env.DISCORD_APP_ID?.trim();
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!app || !/^\d{5,25}$/.test(app) || !token) return "not set up";
  const res = await fetch(`https://discord.com/api/v10/applications/${app}/commands`, {
    method: "PUT",
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json", "User-Agent": "DiscordBot (https://smashy.gg, 1)" },
    body: JSON.stringify(COMMANDS),
    signal: AbortSignal.timeout(8000),
  });
  const out = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Discord said ${res.status}: ${JSON.stringify(out?.message ?? "").slice(0, 200)}`);
  return { commands: Array.isArray(out) ? out.length : 0 };
}
