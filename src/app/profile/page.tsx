import PlayerCard, { MainSlots } from "@/components/profile/PlayerCard";
import Hint from "@/components/ui/Hint";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import TopClips from "@/components/feed/TopClips";
import GameBadge from "@/components/GameBadge";
import { parseMains } from "@/lib/characters";
import { ADULT_AGE, ageFromBirthdate } from "@/lib/age";
import { GAME_KEYS, type GameKey } from "@/lib/games";
import TournamentHistory from "@/components/TournamentHistory";
import { unixNow } from "@/lib/format";
import NotificationBadge from "@/components/social/NotificationBadge";
import MessageBadge from "@/components/messages/MessageBadge";
import { avatarUrl } from "@/lib/avatarLinks";
import { getChecklist } from "@/lib/discovery";
import { MEMBER_INVITES, getMyInviteLink, isInviteOnly, listMyInvites } from "@/lib/invites";
import MyInvites from "./MyInvites";
import GettingStarted from "./GettingStarted";
import MyInviteLink from "./MyInviteLink";
import NotificationSettings from "./NotificationSettings";
import EmailReminders from "@/components/email/EmailReminders";
import MainIconsToggle from "./MainIconsToggle";
import SpoilerModeToggle from "./SpoilerModeToggle";
import DockSetting from "./DockSetting";
import BackgroundSetting from "./BackgroundSetting";
import PushToggle from "@/components/push/PushToggle";
import SignOutButton from "@/components/push/SignOutButton";
import MutedWords from "./MutedWords";
import SignInMethods from "./SignInMethods";
import SavedAccounts from "@/components/accounts/SavedAccounts";
import { getMyUpcomingRsvps } from "@/lib/rsvps";
import LocalTime from "@/components/ui/LocalTime";
import { countOpenReports } from "@/lib/moderation";
import { isSiteAdmin } from "@/lib/scenes";
import { getPlayerHistory, getPlayerRecent } from "@/lib/startgg";
import { withFresh } from "@/lib/composerTemplates";
import { createClient, getUserId } from "@/lib/supabase/server";
import { signOut, unlinkStartgg } from "./actions";
import LanguageSwitch from "@/components/LanguageSwitch";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/core";
import MajorAlertsToggle from "./MajorAlertsToggle";
import StatsToggle from "./StatsToggle";
import { getLinkedPlayer } from "@/lib/playerStats";
import { PageSkeleton } from "@/components/ui/Skeleton";
import Icon from "@/components/ui/Icon";
import AddBirthday from "@/components/AddBirthday";
import NewTab from "@/components/ui/NewTab";
import PageHeader from "@/components/ui/PageHeader";
import SafeForm from "@/components/ui/SafeForm";
import ConfirmSubmit from "@/components/ui/ConfirmSubmit";
import { DISCORD_INVITE } from "@/lib/contact";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.profile") };
}

function GuestProfile() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
      <PageHeader title={<T k="profile.guestTitle" />} />
      <div className="player-card player-guest">
        <span className="player-pic player-pic-none" aria-hidden="true"><Icon name="user" /></span>
        <div className="flex min-w-0 flex-col items-start">
          <p className="text-title font-bold"><T k="profile.guest" /></p>
          <p className="mt-1 text-sm text-muted">
            <T k="profile.guestBody" />
          </p>
          <Link prefetch={false} href="/signin" className="mt-4 btn btn-lg btn-primary">
            <T k="signin.pageTitle" />
          </Link>
        </div>
      </div>
      <div className="settings">
        <section>
          <h2><T k="lang.label" /></h2>
          <LanguageSwitch />
        </section>
        <BackgroundSetting />
        <DockSetting />
      </div>
      {/* The top clips (round 837): the guest profile ended in half a screen of empty space. */}
      <Suspense fallback={null}>
        <TopClips headingId="profile-clips" bleed />
      </Suspense>
    </div>
  );
}

const LINK_ERRORS: Record<string, MessageKey> = {
  cancelled: "people.profile.linkErr.cancelled",
  expired: "people.profile.linkErr.expired",
  taken: "people.profile.linkErr.taken",
  startgg: "people.profile.linkErr.startgg",
  save: "people.profile.linkErr.save",
  not_configured: "people.profile.linkErr.notConfigured",
};

async function StartggSection({ userId, searchParams }: { userId: string; searchParams: PageProps<"/profile">["searchParams"] }) {
  const supabase = await createClient();
  const { data: link } = await supabase
    .from("startgg_links")
    .select("startgg_user_id, startgg_player_id, gamer_tag, startgg_slug")
    .eq("user_id", userId)
    .maybeSingle();
  const { link_error: linkError, linked } = await searchParams;
  const t = await getT();

  if (!link) {
    return (
      <section id="startgg" className="card scroll-mt-24 p-4">
        <h2 className="mb-1 font-bold">{t("people.profile.history")}</h2>
        <p className="text-sm text-muted">{t("people.profile.linkPitch")}</p>
        {typeof linkError === "string" && (
          <p role="alert" className="mt-2 text-sm text-danger">{t(LINK_ERRORS[linkError] ?? "people.profile.linkErr.other")}</p>
        )}
        <a href="/link/startgg" className="mt-3 btn btn-md btn-inverse">
          {t("people.profile.linkButton")}
        </a>
      </section>
    );
  }

  const [history, fresh] = await Promise.all([
    getPlayerHistory(link.startgg_user_id).catch((error) => {
      console.error(error);
      return null;
    }),
    // Tonight's events and placements, before the hours-old history has them.
    getPlayerRecent(link.startgg_user_id, link.startgg_player_id).catch(() => []),
  ]);

  return (
    <section id="startgg" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{t("people.profile.history")}</h2>
        <div className="flex items-center gap-3 text-sm">
          {link.startgg_slug && (
            <a href={`https://www.start.gg/${link.startgg_slug}`} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-foreground">
              {t("people.profile.startggProfile", { tag: link.gamer_tag ?? t("people.profile.startggProfileFallback") })}&nbsp;<Icon name="external" />
            <NewTab /></a>
          )}
          <SafeForm action={unlinkStartgg}>
            <ConfirmSubmit message={t("people.profile.unlinkAsk")} className="py-1.5 text-muted underline">{t("people.profile.unlink")}</ConfirmSubmit>
          </SafeForm>
        </div>
      </div>
      {linked && <p role="status" className="rounded-[4px] bg-surface p-3 text-sm">{t("people.profile.linked")}</p>}
      {history ? (
        <TournamentHistory
          initial={withFresh(history.entries, fresh)}
          initialHasMore={history.totalPages > 1}
          total={history.total}
          now={unixNow()}
        />
      ) : (
        <p className="text-sm text-muted">{t("people.profile.historyFailed")}</p>
      )}
      <p className="text-xs text-muted">{t("people.profile.onlyYou")}</p>
    </section>
  );
}

/** Inviting friends: your personal link (sign-ups open), or your few single-use codes (private beta). */
async function Invites({ userId }: { userId: string }) {
  if (!(await isInviteOnly())) {
    // No link is better than a broken page (e.g. the database is slow): the rest of Profile still shows.
    const mine = await getMyInviteLink(userId).catch(() => null);
    return mine && <MyInviteLink code={mine.code} joined={mine.joined} />;
  }
  if (await isSiteAdmin(userId)) return null; // admins use Admin > Invites
  const codes = await listMyInvites(userId);
  return <MyInvites codes={codes} max={MEMBER_INVITES} />;
}

/** Where each step of the getting-started list is done, when that's further in than the page itself. */
const STEP_SPOTS: Record<string, string> = { picture: "/profile/edit#edit-picture", mains: "/profile/edit#edit-mains", bio: "/profile/edit#edit-bio" };

async function SignInMethodsFromParams({ searchParams }: { searchParams: PageProps<"/profile">["searchParams"] }) {
  const { signin_link: linked, signin_link_error: linkError, email_change: emailChange } = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  return <SignInMethods linked={one(linked)} linkError={one(linkError)} emailChange={one(emailChange)} />;
}

async function ProfileContent({ searchParams }: { searchParams: PageProps<"/profile">["searchParams"] }) {
  const userId = await getUserId();
  const lang = await getLang();
  if (!userId) return <LangProvider lang={lang}><GuestProfile /></LangProvider>;
  const t = await getT();

  const supabase = await createClient();
  const link = getLinkedPlayer(userId).catch(() => null);
  const [{ data: profile, error: profileError }, { data: privateData }, linked, { data: muted }, going, steps] = await Promise.all([
    supabase.from("profiles").select("tag, handle, home_city, games, bio, notify_majors, avatar_path, notification_mutes, mains").eq("id", userId).maybeSingle(),
    supabase.from("private_profile_data").select("date_of_birth").eq("user_id", userId).maybeSingle(),
    link,
    supabase.from("muted_words").select("words").eq("user_id", userId).maybeSingle(),
    getMyUpcomingRsvps(userId),
    // Loaded with the page, not after it: arriving late, the getting-started list pushed everything down (round 1625).
    link.then((l) => getChecklist(userId, !!l)).catch(() => null),
  ]);
  // A database hiccup isn't "no profile yet": it used to send members to the sign-up form (round 1625).
  if (profileError) throw new Error(`profile: ${profileError.message}`);
  if (!profile) redirect("/welcome");

  const isMinor = privateData ? ageFromBirthdate(privateData.date_of_birth) < ADULT_AGE : true;
  const games = (profile.games as string[]).filter((g): g is GameKey => GAME_KEYS.includes(g as GameKey));

  return (
    <LangProvider lang={lang}>
    <div className="flex flex-col gap-4 px-4 py-4">
      <PlayerCard
        tag={profile.tag}
        picture={avatarUrl(profile.avatar_path)}
        handle={<>@{profile.handle}{profile.home_city && ` · ${profile.home_city}`}</>}
        line={games.length > 0 && <p className="player-line">{games.map((g) => <GameBadge key={g} game={g} />)}</p>}
        actions={
          <span className="player-own">
            <Link href={`/u/${profile.handle}`} className="btn btn-sm btn-outline">
              {t("people.profile.viewPublic")}
            </Link>
            <Link href="/profile/edit" className="btn btn-sm btn-outline">{t("people.profile.edit")}</Link>
          </span>
        }
      >
        <div className="player-row empty:hidden">
          <MainSlots mains={parseMains(profile.mains)} label={t("people.u.mains")} />
        </div>
      </PlayerCard>
      {profile.bio && <p className="whitespace-pre-wrap break-words">{profile.bio}</p>}

      {/* Your notifications, messages, saved posts and sets, up top (round 511): they were at the very
          bottom, under all the settings. Sign out stays at the bottom. */}
      <div className="quick">
        <Link href="/notifications"><Icon name="bell" /><span>{t("people.profile.notifications")}</span><NotificationBadge /></Link>
        <Link href="/messages"><Icon name="mail" /><span>{t("nav.messages")}</span><MessageBadge /></Link>
        <Link href="/saved"><Icon name="bookmark" /><span>{t("people.profile.saved")}</span></Link>
        <Link href="/my-sets"><Icon name="gamepad" /><span>{t("people.profile.mySets")}</span></Link>
      </div>
      {(await isSiteAdmin(userId)) && (
        <Link href="/admin" className="tap self-start text-sm font-semibold text-brand">
          {await countOpenReports().then((n) => (n ? t("people.profile.siteAdminReports", { n }) : t("people.profile.siteAdmin")))}
        </Link>
      )}
      {steps && (
        <GettingStarted
          userId={userId}
          title={t("people.profile.gettingStarted")}
          count={t("people.profile.doneOf", { done: steps.filter((i) => i.done).length, total: steps.length })}
          steps={steps.map((i) => ({ key: i.key, label: t(`checklist.${i.key}` as MessageKey), href: STEP_SPOTS[i.key] ?? i.href, done: i.done }))}
          allSet={t("people.profile.allSet")}
        />
      )}

      {!privateData && <AddBirthday currentYear={new Date().getFullYear()} />}
      {isMinor && privateData && (
        <p className="card p-4 text-sm text-muted">
          {t("people.profile.minor")}
        </p>
      )}

      {going.length > 0 && (
        <section aria-labelledby="going-to" className="card flex flex-col gap-2 p-4">
          <h2 id="going-to" className="font-bold">{t("people.profile.goingTo")}</h2>
          <ul className="flex flex-col gap-1">
            {going.map((g) => (
              <li key={g.href + g.startsAt}>
                <Link href={g.href} className="-mx-2 flex items-center justify-between gap-3 rounded-[3px] px-2 py-1.5 hover:bg-surface">
                  <span className="truncate font-semibold"><Icon name="calendar" /> {g.name}</span>
                  <span className="shrink-0 text-sm text-muted"><LocalTime iso={g.startsAt} style="dayDateTime" zone /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Comes from start.gg: it fills in on its own instead of holding up the whole page (round 554). */}
      <Suspense fallback={<div className="card bone h-44" />}>
        <StartggSection userId={userId} searchParams={searchParams} />
      </Suspense>

      {/* Settings: one panel, a quiet section each (look/social.css puts the name at the left on a wide screen). */}
      <div className="settings">
      {/* Each part that arrives late holds about its own height, so the settings under it don't move as you reach for them. */}
      <Suspense fallback={<div className="h-36" />}>
        <Invites userId={userId} />
      </Suspense>

      <Suspense fallback={<div className="bone h-48" />}>
        <SignInMethodsFromParams searchParams={searchParams} />
      </Suspense>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="flex items-center gap-2 text-meta font-semibold uppercase tracking-wide text-muted"><T k="lang.label" /><Hint><T k="lang.note" /></Hint></h2>
        <LanguageSwitch />
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.profile.theme")}</h2>
        <MainIconsToggle />
        <SpoilerModeToggle />
      </section>

      <BackgroundSetting />

      <DockSetting />

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.profile.notifications")}</h2>
        <PushToggle />
        <MajorAlertsToggle on={Boolean(profile.notify_majors)} />
        <Suspense fallback={null}>
          <EmailReminders userId={userId} />
        </Suspense>
        <NotificationSettings muted={(profile.notification_mutes as string[] | null) ?? []} />
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.profile.yourFeed")}</h2>
        <MutedWords words={(muted?.words as string[] | undefined) ?? []} />
      </section>

      {linked && (
        <section className="card flex flex-col gap-2 p-4">
          <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.profile.privacy")}</h2>
          <StatsToggle on={linked.showStats} />
          <Link href={`/u/${profile.handle}?tab=stats`} className="link self-start text-meta">{t("people.profile.seeStats")}</Link>
        </section>
      )}

      <Suspense fallback={<div className="card bone h-36" />}>
        <SavedAccounts mode="profile" />
      </Suspense>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <SignOutButton action={signOut} />
      </div>
      <p className="flex flex-wrap gap-x-4 text-meta text-muted">
        <Link href="/privacy" className="py-2 underline">{t("people.profile.privacy")}</Link>
        <Link href="/terms" className="py-2 underline">{t("signin.terms")}</Link>
        <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" className="py-2 underline">{t("people.profile.discord")}&nbsp;<Icon name="external" /></a>
        <a href="/profile/export" className="py-2 underline" download>{t("people.profile.download")}</a>
        <Link href="/profile/delete" className="py-2 underline">{t("people.profile.delete")}</Link>
      </p>
    </div>
    </LangProvider>
  );
}

export default function ProfilePage(props: PageProps<"/profile">) {
  return (
    <Suspense fallback={<div className="p-4"><PageSkeleton /></div>}>
      <ProfileContent searchParams={props.searchParams} />
    </Suspense>
  );
}
