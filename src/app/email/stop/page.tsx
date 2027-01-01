// Where an email's "Stop these emails" link lands (round 1697): one button, no sign-in needed.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import SafeForm from "@/components/ui/SafeForm";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { isStopToken, stopEmails } from "@/lib/emailReminders";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("alert.email.stop"), robots: { index: false } };
}

async function stop(form: FormData) {
  "use server";
  const token = form.get("t");
  if (isStopToken(token)) await stopEmails({ token });
  redirect("/email/stop?done=1");
}

async function Stop({ searchParams }: Pick<PageProps<"/email/stop">, "searchParams">) {
  const [{ t: token, done }, t] = await Promise.all([searchParams, getT()]);
  const ask = !done && isStopToken(token);
  return (
    <div className="card flex flex-col gap-3 p-5">
      <h1 className="text-xl font-bold">{t(ask ? "alert.email.stopAsk" : done ? "alert.email.stopped" : "alert.email.stopWhere")}</h1>
      {ask ? (
        <SafeForm action={stop}>
          <input type="hidden" name="t" value={token} />
          <button type="submit" className="btn btn-md btn-primary">{t("alert.email.stop")}</button>
        </SafeForm>
      ) : (
        <Link href="/profile" className="btn btn-md btn-outline self-start">{t("alert.email.toProfile")}</Link>
      )}
    </div>
  );
}

export default function StopPage(props: PageProps<"/email/stop">) {
  return (
    <section className="mx-auto w-full max-w-xl px-4 py-6">
      <Suspense fallback={<PageSkeleton />}>
        <Stop searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
