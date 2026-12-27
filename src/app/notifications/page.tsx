import TimeAgo from "@/components/ui/TimeAgo";
import { unixNow } from "@/lib/format";
import FollowBack from "./FollowBack";
import { localAlert, pingCharacter } from "@/lib/pushText";
import MainBadge from "@/components/MainBadge";
import type { Metadata } from "next";
import Link from "next/link";
import PushToggle from "@/components/push/PushToggle";
import { redirect } from "next/navigation";
import { signInPath } from "@/lib/returnTo";
import { Suspense } from "react";
import FollowRequestButtons from "@/components/social/FollowRequestButtons";
import MarkRead from "@/components/social/MarkRead";
import EmptyNote from "@/components/social/EmptyNote";
import PageHeader from "@/components/ui/PageHeader";
import Avatar from "@/components/ui/Avatar";
import { getFollowRequests } from "@/lib/follows";
import { getNotifications, groupNotifications, type NotificationItem } from "@/lib/notifications";
import { createClient, getUserId } from "@/lib/supabase/server";
import { FeedSkeleton } from "@/components/ui/Skeleton";
import TabBar from "@/components/ui/TabBar";
import Icon from "@/components/ui/Icon";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey, Values } from "@/lib/i18n/core";
import { GAMES, type GameKey } from "@/lib/games";

// Events: brackets, check-in, results, majors and weekly digests. Social: everything else.
const EVENT_TYPES = new Set(["major_live", "event_reminder", "weekly_digest", "set_ready", "event_result", "event_update", "ladder_match", "play_ping", "play_ping_main", "play_request", "play_accepted", "practice_reminder", "play_time_new", "play_time_join", "play_time_soon", "play_time_off"]);
/** The colour of the mark: red for "you're up", the post actions' own colours, quiet for the rest (look/social.css). */
const MARKS: Partial<Record<NotificationItem["type"], string>> = { like: "like", reaction: "like", repost: "good", vote: "good", follow_accepted: "good", scene_approved: "good", admin_approved: "good", clip_approved: "good", play_accepted: "good", set_ready: "now", major_live: "now", ladder_match: "now", play_request: "now", event_result: "win" };
type Filter = "all" | "events" | "social";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.notifications"), robots: { index: false } };
}


/** Play alerts store the game's key; show its short name. */
const gameShort = (key: string | undefined) => (key && key in GAMES ? GAMES[key as GameKey].short : "smash");

function describe(n: NotificationItem, t: (key: MessageKey, values?: Values) => string): { icon: React.ReactNode; text: string; href: string } {
  const someone = t("setroom.notif.someone");
  const grouped = ["like", "repost", "vote"].includes(n.type);
  const withOthers = (name: string) => (n.others ? t("setroom.notif.andOthers", { name, n: n.others }) : name);
  const who = grouped ? withOthers(n.actor?.tag ?? someone) : (n.actor?.tag ?? someone);
  // How many people did it (picks the plural verb where the language has one).
  const people = { n: 1 + (n.others ?? 0) };
  const postHref = n.post ? `/post/${n.post.parentId ?? n.post.id}` : "/";
  switch (n.type) {
    case "follow": return { icon: <Icon name="user" />, text: t("setroom.notif.follow", { who }), href: `/u/${n.actor?.handle ?? ""}` };
    case "follow_request": return { icon: <Icon name="lock" />, text: t("setroom.notif.followRequest", { who }), href: `/u/${n.actor?.handle ?? ""}` };
    case "follow_accepted": return { icon: <Icon name="check" />, text: t("setroom.notif.followAccepted", { who }), href: `/u/${n.actor?.handle ?? ""}` };
    case "like": return { icon: <Icon name="heart" filled />, text: t("setroom.notif.like", { who, ...people }), href: postHref };
    case "reply": return { icon: <Icon name="chat" />, text: t("setroom.notif.reply", { who }), href: postHref };
    case "repost": return { icon: <Icon name="repost" />, text: t("setroom.notif.repost", { who, ...people }), href: postHref };
    case "quote": return { icon: <Icon name="chat" />, text: t("setroom.notif.quote", { who }), href: postHref };
    case "vote": return { icon: <Icon name="triangleUp" />, text: n.highlight ? t("setroom.notif.voteTitle", { who, title: n.highlight.title, ...people }) : t("setroom.notif.voteHighlight", { who, ...people }), href: n.highlight ? `/h/${n.highlight.id}` : "/" };
    case "scene_approved": return { icon: <Icon name="check" />, text: t("setroom.notif.sceneApproved", { scene: n.scene?.name ?? "" }), href: n.scene ? `/scenes/${n.scene.slug}` : "/scenes" };
    case "scene_rejected": return { icon: <Icon name="info" />, text: t("setroom.notif.sceneRejected", { scene: n.scene?.name ?? "" }), href: "/scenes" };
    case "admin_approved": return { icon: <Icon name="check" />, text: t("setroom.notif.adminApproved", { scene: n.scene?.name ?? t("setroom.notif.aScene") }), href: n.scene ? `/scenes/${n.scene.slug}` : "/scenes" };
    case "major_live": return { icon: <Icon name="play" />, text: t("setroom.notif.majorLive", { major: n.major?.name ?? t("setroom.notif.aMajor") }), href: n.major ? `/events/${n.major.slug}#watch` : "/events" };
    case "reaction": {
      const emoji = n.emoji && !n.emoji.startsWith("scene:") ? n.emoji : t("setroom.notif.sceneEmoji");
      return { icon: n.emoji && !n.emoji.startsWith("scene:") ? n.emoji : <Icon name="smile" />, text: t("setroom.notif.reaction", { who: withOthers(n.actor?.tag ?? someone), emoji, ...people }), href: postHref };
    }
    case "mention": return { icon: "@", text: t("setroom.notif.mention", { who: n.actor?.tag ?? someone }), href: postHref };
    case "message_request": return { icon: <Icon name="mail" />, text: t("setroom.notif.messageRequest", { who: n.actor?.tag ?? someone }), href: n.conversationId ? `/messages/${n.conversationId}` : "/messages?tab=requests" };
    case "clip_approved": return { icon: <Icon name="play" />, text: n.clip?.title ? t("setroom.notif.clipApprovedTitle", { title: n.clip.title }) : t("setroom.notif.clipApproved"), href: n.clip ? `/reels/${encodeURIComponent(n.clip.clipId)}` : "/reels" };
    case "clip_rejected": return { icon: <Icon name="info" />, text: n.clip?.title ? t("setroom.notif.clipRejectedTitle", { title: n.clip.title }) : t("setroom.notif.clipRejected"), href: "/reels/share" };
    // The stored sentence (event_name) is shown as it was written.
    case "event_update": return { icon: <Icon name="megaphone" />, text: (n.event?.name ?? t("setroom.notif.eventChanged")).replace(/([^.!?。！？])$/, "$1."), href: n.event?.href ?? "/events" };
    case "event_result": return { icon: <Icon name="trophy" />, text: t("setroom.notif.placed", { event: n.event?.name ?? t("setroom.notif.inAnEvent") }), href: n.event?.href ?? "/events" };
    case "ladder_match": {
      const what = n.event?.name ? localAlert(n.event.name, t) : t("setroom.notif.yourLadderMatch");
      return { icon: <Icon name="gamepad" />, text: n.actor ? t("setroom.notif.ladderWith", { what, name: n.actor.tag }) : t("setroom.notif.ladder", { what }), href: n.event?.href ?? "/ladder" };
    }
    case "play_ping": return { icon: <Icon name="gamepad" />, text: t("playnow.notif.ping", { who: n.actor?.tag ?? someone, game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_ping_main": return { icon: <Icon name="gamepad" />, text: t("playnow.notif.pingMain", { who: n.actor?.tag ?? someone, character: pingCharacter(n.event?.name, n.event?.href), game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_request": return { icon: <Icon name="gamepad" />, text: t("playnow.notif.request", { who: n.actor?.tag ?? someone, game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_accepted": return { icon: <Icon name="check" />, text: t("playnow.notif.accepted", { who: n.actor?.tag ?? someone, game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_time_new": return { icon: <Icon name="calendar" />, text: t("playnow.notif.timeNew", { who: n.actor?.tag ?? someone, game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_time_join": return { icon: <Icon name="check" />, text: t("playnow.notif.timeJoin", { who: n.actor?.tag ?? someone, game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_time_soon": return { icon: <Icon name="gamepad" />, text: t("playnow.notif.timeSoon", { game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "play_time_off": return { icon: <Icon name="info" />, text: t("playnow.notif.timeOff", { who: n.actor?.tag ?? someone, game: gameShort(n.event?.name) }), href: n.event?.href ?? "/play" };
    case "set_ready": return { icon: <Icon name="gamepad" />, text: t("setroom.notif.setReady", { what: n.event?.name ?? t("setroom.notif.yourSetReady") }), href: n.event?.href ?? "/events" };
    case "practice_reminder": return { icon: <Icon name="calendar" />, text: n.event?.name ? t("practice.notif.reminder", { what: n.event.name }) : t("practice.notif.reminderPlain"), href: "/practice" };
    case "weekly_digest": return { icon: <Icon name="calendar" />, text: t("setroom.notif.digest", { what: n.event?.name ?? t("setroom.notif.thisWeek") }), href: n.event?.href ?? "/events" };
    case "event_reminder": return { icon: <Icon name="calendar" />, text: t("setroom.notif.reminder", { what: n.event?.name ?? t("setroom.notif.anEventYoureGoingTo") }), href: n.event?.href ?? "/events" };
    case "admin_rejected": return { icon: <Icon name="info" />, text: t("setroom.notif.adminRejected", { scene: n.scene?.name ?? t("setroom.notif.aScene") }), href: "/scenes" };
  }
}

async function Inbox({ searchParams }: { searchParams: PageProps<"/notifications">["searchParams"] }) {
  const userId = await getUserId();
  const { tab } = await searchParams;
  const filter: Filter = tab === "events" || tab === "social" ? tab : "all";
  if (!userId) redirect(signInPath(filter === "all" ? "/notifications" : `/notifications?tab=${filter}`));
  const [t, lang] = await Promise.all([getT(), getLang()]);
  // "Follow back" for new followers you don't follow yet: everyone you follow (or asked to) is read
  // alongside the notifications (round 674; it used to wait for them).
  const supabase = await createClient();
  const [requests, raw, { data: mine }] = await Promise.all([
    getFollowRequests(userId),
    getNotifications(userId),
    supabase.from("follows").select("followee_id, status").eq("follower_id", userId).limit(5000),
  ]);
  const items = groupNotifications(raw).filter((n) => filter === "all" || (filter === "events") === EVENT_TYPES.has(n.type));
  const iFollow = new Map((mine ?? []).map((f) => [f.followee_id, f.status === "pending" ? ("pending" as const) : ("active" as const)]));
  const now = unixNow();

  return (
    <LangProvider lang={lang}>
      <MarkRead />
      <TabBar
        label={t("setroom.notif.types")}
        active={filter}
        tabs={[
          { key: "all", label: t("setroom.notif.all"), href: "/notifications" },
          { key: "events", label: t("setroom.notif.events"), href: "/notifications?tab=events" },
          { key: "social", label: t("setroom.notif.social"), href: "/notifications?tab=social" },
        ]}
      />
      <PushToggle compact />
      {requests.length > 0 && filter !== "events" && (
        <section className="card mx-4 mt-3 flex flex-col gap-3 p-4">
          <h2 className="font-bold">{t("setroom.notif.requests")}</h2>
          {requests.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <Link href={`/u/${p.handle}`} className="min-w-0 flex-1">
                <span id={`req-${p.id}`} className="block truncate font-semibold">{p.tag}</span>
                <span className="block truncate text-sm text-muted">@{p.handle}</span>
              </Link>
              <FollowRequestButtons followerId={p.id} describedBy={`req-${p.id}`} />
            </div>
          ))}
        </section>
      )}
      {items.length === 0 ? (
        <EmptyNote icon="bell">
          <b className="block text-title text-foreground">{t(filter === "events" ? "setroom.notif.emptyEvents" : "setroom.notif.empty")}</b>
          {t(filter === "events" ? "setroom.notif.emptyEventsBody" : "setroom.notif.emptyBody")}
          {filter === "events" && <span className="mt-4 block"><Link href="/events" className="btn btn-md btn-outline">{t("ui.about.findEvents")}</Link></span>}
        </EmptyNote>
      ) : (
        <ul className="card mx-4 my-3 divide-y divide-line overflow-hidden">
          {items.map((n) => {
            const d = describe(n, t);
            return (
              <li key={n.id} className="flex items-center hover:bg-surface">
                <Link href={d.href} className="notif min-w-0 flex-1" data-unread={n.read ? undefined : ""}>
                  {n.actor ? (
                    <span className="relative shrink-0 self-start">
                      <Avatar name={n.actor.tag} src={n.actor.avatarUrl} />
                      <span className="notif-mark notif-mark-small" data-tone={MARKS[n.type]} aria-hidden="true">{d.icon}</span>
                    </span>
                  ) : (
                    <span className="notif-mark" data-tone={MARKS[n.type]} aria-hidden="true">{d.icon}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-sm"><span className="min-w-0">{d.text}</span>{n.actor?.main && n.others === 0 && <MainBadge main={n.actor.main} />}</span>
                    {n.post && <span className="block truncate text-sm text-muted">{n.post.body}</span>}
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      {/* New since last time: a word, not only a tint (round 1625). */}
                      {!n.read && <b className="text-foreground">{t("setroom.notif.new")}</b>}
                      <TimeAgo at={n.createdAt} serverNow={now} />
                    </span>
                  </span>
                </Link>
                {n.type === "follow" && n.actor?.id && (
                  <span className="shrink-0 pr-4 empty:hidden">
                    <FollowBack profileId={n.actor.id} state={iFollow.get(n.actor.id) ?? "none"} isProtected={!!n.actor.protected} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </LangProvider>
  );
}

export default function NotificationsPage(props: PageProps<"/notifications">) {
  return (
    <section>
      <div className="px-4 pt-4 pb-3"><PageHeader title={<T k="setroom.notif.title" />} /></div>
      <Suspense fallback={<FeedSkeleton count={6} />}>
        <Inbox searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
