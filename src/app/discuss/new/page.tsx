import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import { GAMES } from "@/lib/games";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInPath } from "@/lib/returnTo";
import { Suspense } from "react";
import { newThreadPath } from "@/components/discuss/newThreadPath";
import ThreadComposer from "@/components/discuss/ThreadComposer";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { CHARACTERS } from "@/lib/characters";
import { FEED_GAMES, type FeedGame } from "@/lib/postConstants";
import { getUserId } from "@/lib/supabase/server";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.newThread"), robots: { index: false } };
}

async function Composer({ searchParams }: { searchParams: PageProps<"/discuss/new">["searchParams"] }) {
  const sp = await searchParams;
  const game = (FEED_GAMES as readonly string[]).includes(String(sp.game)) ? (sp.game as FeedGame) : "general";
  const valid = (c: unknown) => (game !== "general" && CHARACTERS[game].some((x) => x.key === c) ? String(c) : "");
  const character = valid(sp.character);
  const vs = character ? valid(sp.vs) : "";
  const newPlayer = sp.flair === "newplayer";
  const smash6 = sp.flair === "smash6"; // round 1006: from Discuss's Smash 6 tab
  // After signing in, the form opens with the same choices.
  if (!(await getUserId())) redirect(signInPath(newThreadPath({ game: game === "general" ? "" : game, character, vs, flair: newPlayer || smash6 ? String(sp.flair) : "" })));
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <LangProvider lang={lang}>
      <Link href={game === "general" ? "/discuss" : `/discuss?game=${game}`} className="back-link mx-4 mt-3 text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {t("feed.post.backDiscussions")}</Link>
      <h1 className="px-4 pt-1 text-2xl font-bold">{newPlayer ? t("feed.discuss.ask") : t("feed.discuss.start")}</h1>
      {newPlayer && (
        <p className="px-4 pt-1 text-sm text-muted">
          {game === "general" ? t("feed.discuss.newPlayerNote") : t("feed.discuss.newPlayerNoteGame", { game: GAMES[game].short })}
        </p>
      )}
      {/* The key starts the form afresh when the link's choices change (round 810). The app reuses this
          page when only the address's "?..." part changes, so coming from "Ask a question about Melee"
          after an earlier visit kept the old flair and game instead of New player and Melee. */}
      <ThreadComposer key={`${game}|${character}|${vs}|${newPlayer}|${smash6}`} defaultGame={game} defaultCharacter={character} defaultVs={vs && vs !== character ? vs : ""} defaultFlair={newPlayer ? "newplayer" : smash6 ? "smash6" : undefined} />
    </LangProvider>
  );
}

export default function NewThreadPage(props: PageProps<"/discuss/new">) {
  return (
    <section>
      <Suspense fallback={<PageSkeleton />}>
        <Composer searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
