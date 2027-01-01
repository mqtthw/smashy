// Seeding by rating from a pasted link (round 1693, after StartSeeder's seeding page): the page itself is
// /brackets/startgg/<event>/seeding (round 1085), which could only be reached from a bracket's "More" menu.
import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import NewTab from "@/components/ui/NewTab";
import Icon from "@/components/ui/Icon";
import { T } from "@/lib/i18n/client";
import { STARTSEEDER } from "@/lib/linkDirectory";
import SeedLinkForm from "./SeedLinkForm";

export const metadata: Metadata = {
  title: "Seed a Smash bracket by rating",
  description: "Paste a start.gg link to see a Melee, Ultimate, Project+ or Smash 64 bracket's entrants in the order their ratings from majors suggest, beside their seeds now.",
};

export default function SeedingPage() {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-5 p-4">
      <PageHeader title={<T k="browse.seed.title" />} hint={<T k="browse.seed.intro" />} />
      <SeedLinkForm />
      {/* Ratings here come from majors, so a local's list is mostly players without one: said before they try. */}
      <p className="text-sm text-muted">
        <T k="browse.seed.locals" />{" "}
        <a href={`${STARTSEEDER}/seeding`} target="_blank" rel="noopener noreferrer" className="link">StartSeeder&nbsp;<Icon name="external" /><NewTab /></a>
      </p>
    </section>
  );
}
