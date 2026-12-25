import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ChatRoom from "@/components/play/ChatRoom";
import HostLobbyForm from "@/components/play/HostLobbyForm";
import LobbyList from "@/components/play/LobbyList";
import OnlineLadders from "@/components/play/OnlineLadders";
import TopClips from "@/components/feed/TopClips";
import PlayNow from "@/components/play/PlayNow";
import { getMyPlaySettings, getPlayFriends, getPlayRequests } from "@/lib/playNow";
import { isPlayGame } from "@/lib/playGames";
import { unixNow } from "@/lib/format";
import type { GameKey } from "@/lib/games";
import { CHAT_ROOMS, type ChatRoom as Room } from "@/lib/guardrails";
import { getMyOpenLobby, getOpenLobbies, getRecentChat } from "@/lib/play";
import { regionName } from "@/lib/regions";
import { createClient, getUserId } from "@/lib/supabase/server";
import { hasBirthday } from "@/lib/viewer";
import AddBirthday from "@/components/AddBirthday";
import TabBar from "@/components/ui/TabBar";
import { GAMES, gamesFor } from "@/lib/games";
import { getMyGames } from "@/lib/viewer";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { pageMeta } from "@/lib/siteMeta";
import { signInPath } from "@/lib/returnTo";
import type { MessageKey } from "@/lib/i18n/core";
import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";

const GUEST_POINTS: { text: MessageKey; icon: "gamepad" | "chat" | "pin"; href?: string }[] = [
  { text: "play.guest.point1", icon: "gamepad" },
  { text: "play.guest.point2", icon: "chat" },
  // The Ladder has its own row right under this card; playing in person had none (round 1640).
  { text: "play.guest.point3", icon: "pin", href: "/events" },
];
/** "Open lobbies: find a match" as its name and the rest (Japanese and French write the colon their own way). */
const nameAndRest = (s: string) => {
  const at = s.search(/\s?[:：]/);
  return at < 0 ? [s, ""] : [s.slice(0, at), s.slice(at).replace(/^\s?[:：]\s*/, "")];
};

export const metadata: Metadata = pageMeta("Find people to play Smash: netplay lobbies, chat and ladders", "Find people to play Super Smash Bros. with: open netplay lobbies and live chat for Ultimate, Melee and Project+, ranked ladders, and locals near you.");

/** Rooms to show as tabs: main games, older games this player plays (or is viewing), and General. */
function roomTabs(myGames: string[], current: Room, general: string): { key: Room; label: string }[] {
  const games = gamesFor(current === "general" ? myGames : [...myGames, current]);
  return [...games.map((g) => ({ key: g as Room, label: GAMES[g].short })), { key: "general" as Room, label: general }];
}

async function PlayContent({ searchParams }: { searchParams: PageProps<"/play">["searchParams"] }) {
  const { room: roomParam } = await searchParams;
  const userId = await getUserId();
  const myGames = await getMyGames(userId);
  const [t, lang] = await Promise.all([getT(), getLang()]);
  // With no room picked, open the room for the player's first game (Ultimate players land in Ultimate).
  const first = myGames.find((g) => CHAT_ROOMS.includes(g as Room)) as Room | undefined;
  const room: Room = CHAT_ROOMS.includes(roomParam as Room) ? (roomParam as Room) : first ?? "melee";
  const game: GameKey | undefined = room === "general" ? undefined : room;
  const TABS = roomTabs(myGames, room, t("play.general"));

  const tabs = (
    <TabBar sticky scroll label={t("play.chooseGame")} active={room} tabs={TABS.map((tab) => ({ key: tab.key, label: tab.label, href: `/play?room=${tab.key}` }))} />
  );

  if (!userId) {
    return (
      <LangProvider lang={lang}>
        {tabs}
        <section className="lobby">
          {/* Round 1318: the "for members, joining is free" line is behind the "?". */}
          <h2 className="lobby-title">{t("play.guestTitle")} <Hint>{t("play.guestBody")}</Hint></h2>
          {/* What members get here (round 829): the guest page was one small card over an empty screen. */}
          <Link prefetch={false} href={signInPath(`/play?room=${room}`)} className="btn btn-lg btn-primary btn-hero self-start">{t("play.join")}</Link>
          <ul className="lobby-points">
            {GUEST_POINTS.map((p) => {
              const [name, rest] = nameAndRest(t(p.text));
              return (
                <li key={p.text}>
                  <span className="door-mark" aria-hidden="true"><Icon name={p.icon} /></span>
                  <span>{p.href ? <Link href={p.href} className="link"><b>{name}</b></Link> : <b>{name}</b>}{rest && <span className="block text-meta text-muted first-letter:uppercase">{rest}</span>}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-meta text-muted">{t("play.guest.quiet")}</p>
        </section>
        <OnlineLadders game={game} />
        {/* This game's top clips (round 837): the guest page ended in half a screen of empty space. */}
        <div className="mt-6">
          <Suspense fallback={null}>
            <TopClips headingId="play-clips" game={game} />
          </Suspense>
        </div>
      </LangProvider>
    );
  }

  const supabase = await createClient();
  const [lobbies, hosting, chat, { data: profile }, requests, friends, settings, birthday] = await Promise.all([
    // A slow database costs this part, not the page: a live refresh that failed used to swap the whole page, and
    // whatever was being typed, for the error screen (round 1625). null: couldn't be read.
    getOpenLobbies(game).catch(() => null),
    getMyOpenLobby(userId).catch(() => null),
    getRecentChat(room).catch(() => null),
    supabase.from("profiles").select("home_city, region").eq("id", userId).maybeSingle(),
    getPlayRequests(userId),
    getPlayFriends(),
    getMyPlaySettings(userId),
    hasBirthday(userId),
  ]);
  const playGame = isPlayGame(room) ? room : null;

  return (
    <LangProvider lang={lang}>
      {tabs}
      {!birthday && (
        <div className="mx-4 mt-3">
          <AddBirthday currentYear={new Date().getFullYear()} next={`/play?room=${room}`} title={t("people.birthday.toMessageTitle")} body={t("people.birthday.toMessageBody")} />
        </div>
      )}
      <PlayNow game={playGame} myGames={myGames.filter(isPlayGame)} requests={requests} friends={friends} settings={settings} viewerId={userId} serverNow={unixNow() * 1000} />
      {/* Each part of Play is its own glass panel (round 502). Matthew tried another order (round 507) and
          went back to this one (round 509). */}
      <section className="card mx-4 mt-3 overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2">
          <h2 className="font-bold">{t("play.openLobbies")}</h2>
          <HostLobbyForm key={room} defaultGame={game ?? "melee"} defaultRegion={profile?.home_city ?? regionName(profile?.region)} slippiCode={settings.codes.melee} showing={game ?? null} hosting={hosting} serverNow={unixNow() * 1000} />
        </div>
        <LobbyList lobbies={lobbies} viewerId={userId} serverNow={unixNow() * 1000} />
      </section>
      <OnlineLadders game={game} />
      <section className="card mx-4 my-3">
        <h2 className="px-4 pt-4 font-bold">{t("play.roomChat", { room: TABS.find((tab) => tab.key === room)!.label })}</h2>
        {/* key={room}: a fresh chat (and live connection) per room */}
        <ChatRoom key={room} room={room} initial={chat} viewerId={userId} pingOn={!!playGame && settings.pingGames.includes(playGame)} />
      </section>
    </LangProvider>
  );
}

export default function PlayPage(props: PageProps<"/play">) {
  return (
    // data-side-space: room for the right-hand column on wide screens from the first paint (motion.css).
    <section data-side-space>
      <div className="px-4 pt-4 pb-2">
        <PageHeader title={<T k="nav.play" />} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} className="p-4" />}>
        <PlayContent searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
