// Melee's frame data (round 1689, Matthew: "We need everything that fightcore.gg has"): search any move, or pick a
// character; and the whole cast's speeds and weights side by side. Everything is read from the game's own files
// (tools/melee-disc/build-frame-data.mjs); nothing here touches the database.
import type { Metadata } from "next";
import Link from "next/link";
import CharacterIcon from "@/components/CharacterIcon";
import CastTable from "@/components/frames/CastTable";
import FrameSearch from "@/components/frames/FrameSearch";
import Hint from "@/components/ui/Hint";
import NewTab from "@/components/ui/NewTab";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import { CHARACTERS } from "@/lib/characters";
import { discordInvite } from "@/lib/discordInvite";
import { FRAME_STATS } from "@/lib/frameDataFiles";
import { T } from "@/lib/i18n/client";
import { pageMeta } from "@/lib/siteMeta";

export const metadata: Metadata = pageMeta(
  "Melee frame data: every move's frames and hitboxes",
  "Super Smash Bros. Melee frame data for all 26 characters: startup, active frames, landing lag, damage, knockback and shield stun, with a frame-by-frame hitbox viewer, GIFs and a crouch cancel calculator.",
);

export default function FrameDataPage() {
  const invite = discordInvite();
  return (
    <section className="flex flex-col gap-5 p-4">
      <PageHeader
        back={<Link href="/games/melee" className="self-start py-0.5 text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> Super Smash Bros. Melee</Link>}
        title={<T k="frames.title" />}
        hint={<T k="frames.intro" />}
        action={<Link href="/frame-data/crouch-cancel" className="btn btn-sm btn-outline"><T k="frames.calc" /></Link>}
      />
      <FrameSearch />
      <section aria-labelledby="pick" className="flex flex-col gap-3">
        <h2 id="pick" className="font-bold"><T k="frames.pick" /></h2>
        <ul className="fr-cast">
          {CHARACTERS.melee.map((c) => (
            <li key={c.key}><Link href={`/frame-data/${c.key}`}><CharacterIcon game="melee" character={c.key} size={32} /><span>{c.name}</span></Link></li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="cast" className="card flex flex-col gap-3 p-4">
        <h2 id="cast" className="flex items-center gap-2 font-bold"><T k="frames.cast" /> <Hint><T k="frames.castHint" /></Hint></h2>
        <CastTable stats={FRAME_STATS} />
      </section>
      {invite && (
        <section aria-labelledby="bot" className="card flex flex-col items-start gap-3 p-4">
          <h2 id="bot" className="font-bold"><T k="frames.bot.title" /></h2>
          <p className="text-sm text-muted"><T k="frames.bot.line" values={{ a: "/move fox up smash", b: "/crouchcancel", c: "/character" }} /></p>
          <a href={invite} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-primary"><T k="frames.bot.add" /><NewTab /></a>
        </section>
      )}
    </section>
  );
}
