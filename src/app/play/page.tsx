import type { Metadata } from "next";
import { Suspense } from "react";
import ChatRoom from "@/components/play/ChatRoom";
import HostLobbyForm from "@/components/play/HostLobbyForm";
import LobbyList from "@/components/play/LobbyList";
import ChatFold from "@/components/play/ChatFold";
import GuestPlay from "@/components/play/GuestPlay";
import { PlayLocals, WhileYouWait } from "@/components/play/PlayAround";
import PlayTimes from "@/components/play/PlayTimes";
import TopClips from "@/components/feed/TopClips";
import PlayNow from "@/components/play/PlayNow";
import { getMyPlaySettings, getPlayBoard, getPlayFriends, getPlayRequests } from "@/lib/playNow";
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
import PageHeader from "@/components/ui/PageHeader";

// Each main game's room has its own title and address for search engines (round 1684): "find melee players online".
const ROOM_TEXT: Partial<Record<Room, { title: string; description: string }>> = {
  melee: { title: "Find Melee players online: netplay lobbies and ladder", description: "Find people to play Super Smash Bros. Melee with online: see who's looking now, set a time, join or host a lobby with your Slippi code, or play ranked. Free." },
  ultimate: { title: "Find Smash Ultimate players online: arenas and ladder", description: "Find people to play Super Smash Bros. Ultimate with online: see who's looking now, set a time, join or open an arena, or play ranked. Free." },
  pplus: { title: "Find Project+ players online: netplay lobbies and ladder", description: "Find people to play Project+ with online: see who's looking now, set a time, join or host a netplay lobby, or play ranked. Free." },
};

export async function generateMetadata({ searchParams }: PageProps<"/play">): Promise<Metadata> {
  const { room } = await searchParams;
  const text = typeof room === "string" && Object.hasOwn(ROOM_TEXT, room) ? ROOM_TEXT[room as Room] : undefined;
  if (text) return pageMeta(text.title, text.description, { alternates: { canonical: `/play?room=${room}` } });
  return pageMeta("Find people to play Smash: netplay lobbies, chat and ladders", "Find people to play Super Smash Bros. with: open netplay lobbies and live chat for Ultimate, Melee and Project+, ranked ladders, and locals near you.", { alternates: { canonical: "/play" } });
}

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
  // With no room picked, open the room for the player's first game; Ultimate for everyone else (round 1668: it was
  // Melee, and most new members play Ultimate).
  const first = myGames.find((g) => CHAT_ROOMS.includes(g as Room)) as Room | undefined;
  const room: Room = CHAT_ROOMS.includes(roomParam as Room) ? (roomParam as Room) : first ?? "ultimate";
  const game: GameKey | undefined = room === "general" ? undefined : room;
  const playGame = isPlayGame(room) ? room : null;
  const TABS = roomTabs(myGames, room, t("play.general"));

  const tabs = (
    <TabBar sticky scroll label={t("play.chooseGame")} active={room} tabs={TABS.map((tab) => ({ key: tab.key, label: tab.label, href: `/play?room=${tab.key}` }))} />
  );

  if (!userId) {
    return (
      <LangProvider lang={lang}>
        {tabs}
        <GuestPlay game={playGame} room={room} />
        <Suspense fallback={null}><PlayLocals game={game ?? null} userId={null} /></Suspense>
        <WhileYouWait game={game ?? null} />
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
  const [lobbies, hosting, chat, { data: profile }, requests, friends, settings, birthday, board] = await Promise.all([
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
    getPlayBoard(playGame),
  ]);
  const serverNow = unixNow() * 1000;

  return (
    <LangProvider lang={lang}>
      {tabs}
      {!birthday && (
        <div className="mx-4 mt-3">
          <AddBirthday currentYear={new Date().getFullYear()} next={`/play?room=${room}`} title={t("people.birthday.toMessageTitle")} body={t("people.birthday.toMessageBody")} />
        </div>
      )}
      <PlayNow
        game={playGame}
        myGames={myGames.filter(isPlayGame)}
        requests={requests}
        friends={friends}
        looking={board?.looking ?? null}
        lobbiesOpen={!!lobbies?.length}
        settings={settings}
        viewerId={userId}
        serverNow={serverNow}
      >
        <LobbyList lobbies={lobbies} viewerId={userId} serverNow={serverNow} />
        <HostLobbyForm key={room} defaultGame={game ?? "ultimate"} defaultRegion={profile?.home_city ?? regionName(profile?.region)} slippiCode={settings.codes.melee} showing={game ?? null} hosting={hosting} serverNow={serverNow} />
      </PlayNow>
      <PlayTimes game={playGame} myGames={myGames.filter(isPlayGame)} times={board?.times ?? null} viewerId={userId} serverNow={serverNow} />
      <Suspense fallback={null}><PlayLocals game={game ?? null} userId={userId} /></Suspense>
      <WhileYouWait game={game ?? null} />
      <ChatFold key={`chat-${room}`} heading={t("play.roomChat", { room: TABS.find((tab) => tab.key === room)!.label })} open={!!chat?.length}>
        {/* key={room}: a fresh chat (and live connection) per room */}
        <ChatRoom key={room} room={room} initial={chat} viewerId={userId} />
      </ChatFold>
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
