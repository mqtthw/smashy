// The assistant's inbox (docs/persona/runner.md): the hourly Claude task asks here first. Reads anything new from
// Gmail, the help form, Discord and a few Bluesky searches (and posts the daily X shortlist), then answers with
// what still needs a decision, the settings (kill switch, the day Smashy may start sending on its own) and this
// week's most-watched clips for social posts. Only callers with the assistant's secret (PERSONA_API_SECRET) get in.
import { connection } from "next/server";
import { newInbox, personaAuthorized, personaSettings, postShortlist, retryCards, socialContext, syncInbox } from "@/lib/persona";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

export async function GET(request: Request) {
  // The secret is checked before anything else runs (no database, no Gmail, no Discord).
  if (!personaAuthorized(request)) return new Response("Not allowed", { status: 401 });
  await connection();
  const db = createAdminClient();
  const [synced, cardsShown, shortlist] = await Promise.all([
    syncInbox(db),
    retryCards(db),
    postShortlist(db).catch((e) => `posting the X shortlist failed: ${e instanceof Error ? e.message : e}`.slice(0, 200)),
  ]);
  const [settings, items, social] = await Promise.all([personaSettings(db), newInbox(20, db), socialContext(db)]);
  return Response.json(
    { settings, synced, cardsShown, shortlist, items, social },
    { headers: { "Cache-Control": "no-store" } },
  );
}
