import Link from "next/link";
import type { ReactNode } from "react";
import BackLink from "@/components/ui/BackLink";
import { T } from "@/lib/i18n/client";
import { APP_PUBLISHER, CONTACT_EMAIL, OPERATOR_NAME } from "@/lib/contact";

/** How people reach Smashy about privacy and safety (lib/contact.ts). */
export function ContactLine() {
  return <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a>;
}

/** Who runs Smashy (lib/contact.ts). Nothing until both names are filled in. */
export function OperatorLine() {
  if (!OPERATOR_NAME || !APP_PUBLISHER) return null;
  return (
    <p>
      Smashy is run by {OPERATOR_NAME}. The App Store and Google Play apps are published by {APP_PUBLISHER} on
      Smashy&apos;s behalf. You can reach us at <ContactLine />.
    </p>
  );
}

/** Shared layout for the privacy policy and terms. The frame follows the visitor's language; the documents stay English. */
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article className="legal measure mx-auto flex flex-col gap-4 px-4 py-6">
      <header className="flex flex-col gap-1">
        {/* Back to the page you came from (round 1625): these are linked from sign-up, About and the FAQ, not only Profile. */}
        <BackLink href="/profile" label="ui.legal.back" className="self-start py-1 text-meta text-muted hover:text-foreground" />
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-meta text-muted"><T k="ui.legal.updated" values={{ date: updated }} /></p>
      </header>
      {children}
      <p className="mt-6 border-t border-line pt-4 text-meta text-muted">
        <Link href="/privacy" className="link"><T k="ui.legal.privacy" /></Link> · <Link href="/terms" className="link"><T k="ui.legal.terms" /></Link>
      </p>
    </article>
  );
}
