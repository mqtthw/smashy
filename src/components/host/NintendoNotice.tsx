// The notice Nintendo's Community Tournament Guidelines ask for on tournament pages (round 1615), in their own
// English words: shown on /online and on the events Smashy runs.
import NewTab from "@/components/ui/NewTab";
import { NINTENDO_TERMS } from "@/lib/onlineSeriesPick";

export default function NintendoNotice() {
  return (
    <p className="text-meta text-muted" lang="en">
      Nintendo is not a sponsor of or affiliated with this tournament.{" "}
      <a href={NINTENDO_TERMS.href} target="_blank" rel="noopener noreferrer" className="link">
        {NINTENDO_TERMS.title}
        <NewTab />
      </a>
    </p>
  );
}
