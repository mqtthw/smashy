import Icon from "@/components/ui/Icon";
import { authErrorText, readAuthErrorCode } from "@/lib/authErrors";
import SavedAccounts from "@/components/accounts/SavedAccounts";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Logo from "@/components/Logo";
import { AGE_BLOCK_COOKIE } from "@/lib/age";
import { getUserId } from "@/lib/supabase/server";
import { getAuthProviders } from "@/lib/authProviders";
import { INVITE_COOKIE, isInviteOnly } from "@/lib/invites";
import JoinPanel from "@/components/accounts/JoinPanel";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { joinReason } from "@/lib/joinTarget";
import { RETURN_COOKIE, safeReturnPath } from "@/lib/returnTo";
import { signInNext } from "@/lib/signinNext";
import LanguageSwitch from "@/components/LanguageSwitch";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.join") };
}

/** The steps in the visitor's language from the first paint (the forms are client components). */
async function SignInSteps(props: Pick<PageProps<"/signin">, "searchParams">) {
  const steps = await Steps(props);
  return <LangProvider lang={await getLang()}>{steps}</LangProvider>;
}

async function Steps({ searchParams }: Pick<PageProps<"/signin">, "searchParams">) {
  if (await getUserId()) redirect("/welcome");

  const cookieStore = await cookies();
  const { error, next: nextParam } = await searchParams;
  const t = await getT();
  // Only Smashy's own codes are shown: never words taken from the address (round 683).
  const errorCode = readAuthErrorCode(error);
  const next = signInNext(nextParam, errorCode !== null, cookieStore.get(RETURN_COOKIE)?.value);

  if (cookieStore.get(AGE_BLOCK_COOKIE)) {
    return (
      <div className="card p-4">
        <p className="font-semibold">{t("signin.tooYoung")}</p>
        <p className="mt-1 text-sm text-muted">{t("signin.tooYoungBody")}</p>
        <Link href="/events" className="mt-3 inline-block text-sm text-brand">{t("signin.browseEvents")} <Icon name="arrowRight" /></Link>
      </div>
    );
  }

  const providers = await getAuthProviders();
  return (
    <div className="card card-cut flex flex-col gap-5 p-5">
      {errorCode && <p role="alert" className="rounded-[3px] bg-danger/10 p-3 text-sm text-danger">{authErrorText(t, errorCode)}</p>}
      {/* Accounts saved on this device (round 699): back in with one tap. */}
      <SavedAccounts mode="signin" next={next || "/"} />
      {/* Until sign-in emails go through Smashy's own mail setup (docs/launch-checklist.md), it points people to Discord. */}
      <JoinPanel next={next} google={providers.google} emailReady={process.env.NEXT_PUBLIC_EMAIL_SIGNIN_READY === "1"} />
    </div>
  );
}

/** Why to join, matched to the button they came from (claiming a page, hosting…). */
async function JoinReason({ searchParams }: Pick<PageProps<"/signin">, "searchParams">) {
  return (await getT())(joinReason(safeReturnPath((await searchParams).next)));
}

/** Private beta: explain that joining needs an invite (and confirm one was picked up from a link). */
async function BetaNotice() {
  if (!(await isInviteOnly())) return null;
  const code = (await cookies()).get(INVITE_COOKIE)?.value;
  const t = await getT();
  return (
    <p className="card mt-3 p-3 text-sm">
      {code ? (
        t("signin.inviteSaved", { code })
      ) : (
        t("signin.privateBeta")
      )}
    </p>
  );
}

export default function SignInPage(props: PageProps<"/signin">) {
  return (
    <section className="mx-auto flex max-w-md flex-col gap-6 p-6">
      <header>
        <LanguageSwitch className="mb-2 justify-end" />
        <h1 className="flex flex-wrap items-baseline gap-x-2 text-2xl font-bold"><T k="signin.title" /> <Logo className="max-w-full text-4xl" /></h1>
        <p className="mt-2 text-muted">
          <Suspense fallback={<T k="signin.intro" />}>
            <JoinReason searchParams={props.searchParams} />
          </Suspense>
        </p>
        <Suspense fallback={null}>
          <BetaNotice />
        </Suspense>
      </header>
      <Suspense fallback={<PageSkeleton />}>
        <SignInSteps searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
