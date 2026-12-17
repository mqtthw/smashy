import "server-only";
// Matthew's side of the assistant in Discord (docs/persona/): the Approve / Edit / Reject / "I posted it" buttons
// on cards in #smashy-drafts, the edit box, /assistant stop | start | status | log (the kill switch), and
// /assistant reply <tweet link> (asks Smashy to draft a reply to a tweet).
// Only the Discord account in PERSONA_OWNER_DISCORD_ID may use any of it; everyone else gets a polite no.
import { after } from "next/server";
import { commandOf, reply, userIdOf, type Interaction } from "@/lib/discordInteractions";
import { PersonaError, addTweet, decide, draftForEdit, personaSettings, recentLog, setPaused } from "@/lib/persona";
import { gmailHealth } from "@/lib/personaGmail";
import { parseButton } from "@/lib/personaRules";
import { createAdminClient } from "@/lib/supabase/admin";

const ownerId = () => process.env.PERSONA_OWNER_DISCORD_ID?.trim() || null;
const isOwner = (i: Interaction) => Boolean(ownerId()) && userIdOf(i) === ownerId();
const whoName = (i: Interaction) => i.member?.user?.username ?? i.user?.username ?? "Matthew";

/** A private note to the person who tapped, sent after the quick "got it" answer. */
async function privateNote(i: Interaction, content: string) {
  if (!i.application_id || !i.token) return;
  await fetch(`https://discord.com/api/v10/webhooks/${i.application_id}/${i.token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: content.slice(0, 1900), flags: 64, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => {});
}

const problem = (e: unknown) => (e instanceof PersonaError ? e.message : "Something went wrong on smashy.gg; the card shows the latest state.");

/** Button taps (type 3) and the edit box being sent (type 5). Returns Discord's answer. */
export async function personaComponent(i: Interaction): Promise<object | null> {
  const parsed = parseButton(String(i.data?.custom_id ?? ""));
  if (!parsed) return null;
  if (!isOwner(i)) return reply("Only Matthew can decide on Smashy's drafts.", true);
  const { action, id } = parsed;
  const by = whoName(i);

  if (i.type === 3 && action === "edit") {
    const d = await draftForEdit(id).catch(() => null);
    if (!d) return reply("That draft is gone.", true);
    if (!d.editable) return reply("That draft was already decided.", true);
    return {
      type: 9,
      data: {
        custom_id: `persona:save:${id}`,
        title: "Edit, then send",
        components: [{ type: 1, components: [{ type: 4, custom_id: "body", label: "Text", style: 2, value: d.body.slice(0, 4000), max_length: 4000, required: true }] }],
      },
    };
  }

  if (i.type === 5 && action === "save") {
    const body = String(i.data?.components?.[0]?.components?.[0]?.value ?? "");
    after(() => decide(id, "edit", by, body).catch((e) => privateNote(i, `Not sent: ${problem(e)}`)));
    return { type: 6 };
  }

  if (i.type === 3 && (action === "approve" || action === "reject" || action === "posted")) {
    after(() => decide(id, action, by).catch((e) => privateNote(i, `Didn't work: ${problem(e)}`)));
    return { type: 6 }; // "got it": the card itself changes when the work is done
  }
  return reply("I don't know that button.", true);
}

/** /assistant stop | start | status | log | reply. Returns null for other commands. */
export async function personaCommand(i: Interaction): Promise<object | null> {
  const { path, options } = commandOf(i);
  if (path[0] !== "assistant") return null;
  if (!isOwner(i)) return reply("Only Matthew can use this.", true);
  const db = createAdminClient();
  try {
    if (path[1] === "stop") {
      await setPaused(true, whoName(i), db);
      return reply("⏸️ **Smashy is paused.** Nothing will be sent or posted until you use `/assistant start`. Drafts and escalations still come to you here.", true);
    }
    if (path[1] === "start") {
      await setPaused(false, whoName(i), db);
      const s = await personaSettings(db);
      if (s.pausedBy === "env") return reply("The switch is on, but Smashy is still paused by the PERSONA_PAUSED setting in Vercel. Remove that setting to let it send.", true);
      return reply(`▶️ **Smashy is running.** ${s.today < s.autoSendFrom ? `Until ${s.autoSendFrom}, everything still waits for your approval.` : "Allowed kinds of replies and posts may go out on their own."}`, true);
    }
    if (path[1] === "status") {
      const [s, { count }, gmail] = await Promise.all([
        personaSettings(db),
        db.from("persona_drafts").select("id", { count: "exact", head: true }).eq("status", "pending"),
        gmailHealth(),
      ]);
      const mode = s.paused ? `⏸️ Paused${s.pausedBy === "env" ? " (by the PERSONA_PAUSED setting in Vercel)" : ""}` : "▶️ Running";
      const auto = s.today < s.autoSendFrom ? `Drafts only until ${s.autoSendFrom} (today is ${s.today}).` : "Allowed kinds may go out on their own.";
      const mail = gmail.ok
        ? "📬 Gmail: connected."
        : gmail.why.startsWith("not set up")
          ? "⚠️ **Gmail isn't set up yet**, so Smashy can't read or answer email. Steps: docs/persona/setup.md, Step 3."
          : `⚠️ **Gmail access is failing:** ${gmail.why}. Smashy can't read or answer email until it's fixed.`;
      return reply(`${mode}. ${auto} Drafts waiting for you: ${count ?? 0}.
${mail}`, true);
    }
    if (path[1] === "reply") {
      // Reading the tweet can take a few seconds, longer than Discord waits: answer now, report after.
      const link = String(options.link ?? "");
      const by = whoName(i);
      after(() =>
        addTweet(link, by, db)
          .catch((e) => {
            console.error("persona: /assistant reply failed", e instanceof Error ? e.message : e);
            return "That didn't work; nothing was added. Try again in a minute.";
          })
          .then((msg) => privateNote(i, msg)),
      );
      return reply("Reading the tweet…", true);
    }
    if (path[1] === "log") {
      const rows = await recentLog(12, db);
      if (!rows.length) return reply("Nothing in the log yet.", true);
      const lines = rows.map((r) => `\`${r.at.slice(5, 16).replace("T", " ")}\` **${r.action}** ${r.summary.slice(0, 120)}${r.url ? ` <${r.url}>` : ""}`);
      return reply(`Latest first (UTC):\n${lines.join("\n")}`, true);
    }
  } catch (e) {
    console.error("persona: /assistant failed", e instanceof Error ? e.message : e);
    return reply("That didn't work. If you were trying to stop Smashy, set PERSONA_PAUSED=1 in Vercel as a backup.", true);
  }
  return reply("Use /assistant stop, start, status, log or reply.", true);
}
