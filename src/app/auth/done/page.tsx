// Where the new sign-in tab lands once Discord or Google is done (lib/signinTab.ts): it tells the tab
// that opened it and closes itself. Nobody is meant to stay here.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { createClient, getUserId } from "@/lib/supabase/server";
import SignInDone from "./done";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("signin.tab.done"), robots: { index: false } };
}

async function Done() {
  const userId = await getUserId();
  if (!userId) redirect("/signin");
  const supabase = await createClient();
  // A new account still has a tag to pick (/welcome); the first tab goes there instead of reloading.
  const { data: profile } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
  return (
    <LangProvider lang={await getLang()}>
      <SignInDone needsSetup={!profile} />
    </LangProvider>
  );
}

export default function SignInDonePage() {
  return (
    <section className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <Suspense fallback={null}>
        <Done />
      </Suspense>
    </section>
  );
}
