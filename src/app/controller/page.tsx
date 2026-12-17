// Controllers on Smashy (round 1395): plug in a GameCube controller or any other, see it read live, set one up. A
// static page: the controllers are read in the browser (components/pad/ControllerPage.tsx), so visits cost no server time.
import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import ControllerPage from "@/components/pad/ControllerPage";
import { T } from "@/lib/i18n/client";
import { pageMeta } from "@/lib/siteMeta";

export const metadata: Metadata = pageMeta(
  "Controllers",
  "Use a GameCube controller on Smashy: Nintendo's adapter, MAYFLASH and Input Integrity adapters, and most other controllers, in the Arcade and around the site.",
);

export default function Controller() {
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <PageHeader title={<T k="ui.ctl.title" />} hint={<T k="ui.ctl.intro" />} />
      <ControllerPage />
    </section>
  );
}
