import IntentLink from "@/components/ui/IntentLink";
import { getRegionEvents } from "@/lib/events";
import { whenLabel } from "@/lib/format";
import { parseMains } from "@/lib/characters";
import { isGameKey } from "@/lib/games";
import { tagFromSignIn } from "@/lib/signupPrefill";
import { detectedRegion } from "@/lib/viewerRegion";
import { HOME_REGION, isRegion, regionName } from "@/lib/regions";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { INVITE_COOKIE } from "@/lib/invites";
import { RETURN_COOKIE, safeReturnPath } from "@/lib/returnTo";
import { createClient, getUserId } from "@/lib/supabase/server";
import { AreaStep, BirthdayStep, PlayStep, SlotCard, TagStep } from "./steps";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { readStep, worthReturningTo } from "@/lib/welcomeSteps";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.welcome") };
}

type Props = Pick<PageProps<"/welcome">, "searchParams">;

async function Setup(props: Props) {
  const step = await Step(props);
  return <LangProvider lang={await getLang()}>{step}</LangProvider>;
}

async function Step({ searchParams }: Props) {
  const userId = await getUserId();
  if (!userId) redirect("/signin");

  const jar = await cookies();
  const back = safeReturnPath(jar.get(RETURN_COOKIE)?.value);
  const supabase = await createClient();
  const { data: profile, error } = await supabase.from("profiles").select("tag, handle, home_city, region, games, mains").eq("id", userId).maybeSingle();
  if (error) throw new Error(`profile: ${error.message}`); // a database hiccup: a member must not be asked to sign up again

  if (!profile) {
    // No profile yet: make sure the account still exists (a browser can hold a login for a deleted account).
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError?.name === "AuthRetryableFetchError") throw userError; // no answer: the login may be fine, so it stays
    if (userError) redirect("/auth/signout");
    // Private beta: a code is needed (an invite link fills it in).
    const { data: needsInvite } = await supabase.rpc("needs_invite");
    return (
      <TagStep
        needsInvite={needsInvite === true}
        inviteCode={jar.get(INVITE_COOKIE)?.value ?? ""}
        suggestedTag={tagFromSignIn(userData.user?.app_metadata?.provider, userData.user?.user_metadata)}
        email={userData.user?.email ?? ""}
      />
    );
  }

  const step = readStep((await searchParams).step);
  // Signing in again: back to the page that asked them to sign in, if any.
  if (!step) redirect(back ?? "/profile");

  const region = isRegion(profile.region) ? profile.region : ((await detectedRegion()) ?? HOME_REGION);
  const me = { tag: profile.tag, handle: profile.handle, city: profile.home_city, games: (profile.games ?? []).filter(isGameKey), mains: parseMains(profile.mains) };
  if (step === "play") return <PlayStep key={JSON.stringify([me.games, me.mains])} me={me} />;
  if (step === "birthday") return <BirthdayStep me={me} currentYear={new Date().getFullYear()} />;
  if (step === "area") return <AreaStep key={JSON.stringify([region, me.city])} me={me} region={region} cities={await citiesIn(region)} />;

  // Done. Someone who was in the middle of something goes back to it; everyone else gets places to start.
  const task = worthReturningTo(back);
  if (task) redirect(task);
  return <Done me={me} region={region} />;
}

async function Done({ me, region }: { me: Parameters<typeof SlotCard>[0]; region: string }) {
  const [t, lang, events] = await Promise.all([getT(), getLang(), getRegionEvents(region).catch(() => null)]);
  const plays = me.games ?? [];
  const coming = events?.tournaments ?? [];
  // The next one with a game they play, else simply the next one.
  const next = (plays.length ? coming.find((e) => e.events.some((x) => plays.includes(x.game))) : undefined) ?? coming[0];
  const doors = [
    { href: "/events", title: t("ui.guest.new.s.local"), sub: next ? `${next.name} · ${whenLabel(next, undefined, lang)}` : t("ui.guest.new.s.localText") },
    { href: "/new", title: t("feed.discuss.newToSmash"), sub: t("ui.guest.new.s.startText") },
    { href: "/profile#startgg", title: t("feed.welcome.claim"), sub: t("feed.welcome.claimNote") },
  ];
  return (
    <div className="flex flex-col gap-5">
      <SlotCard {...me} land />
      <header>
        <h1 className="text-2xl font-bold">{t("feed.welcome.in", { tag: me.tag })}</h1>
        {coming.length > 0 && <p className="mt-1 text-muted">{t("feed.welcome.coming", { n: coming.length, region: regionName(region) })}</p>}
      </header>
      <ul className="menu-list" style={{ "--rows": doors.length, gridTemplateColumns: "minmax(0, 1fr)" } as CSSProperties}>
        {doors.map((d) => (
          <li key={d.href}>
            <IntentLink href={d.href} className="menu-bar">
              <span className="menu-bar-text pr-6">
                <span className="menu-bar-title">{d.title}</span>
                <span className="menu-bar-sub line-clamp-2">{d.sub}</span>
              </span>
            </IntentLink>
          </li>
        ))}
      </ul>
      <IntentLink href="/" className="btn btn-lg btn-outline">{t("feed.welcome.toFeed")}</IntentLink>
    </div>
  );
}

/** The cities with the most Smash events in a region (suggestions for "Home city"). */
async function citiesIn(region: string): Promise<string[]> {
  const events = await getRegionEvents(region).catch(() => null);
  const counts = new Map<string, number>();
  for (const t of events?.tournaments ?? []) if (t.city) counts.set(t.city, (counts.get(t.city) ?? 0) + 1);
  for (const w of events?.expected ?? []) if (w.city) counts.set(w.city, (counts.get(w.city) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([c]) => c);
}

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <Suspense fallback={<PageSkeleton />}>
        <Setup searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
