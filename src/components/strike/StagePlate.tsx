import { stageKey } from "@/lib/stageLayouts";
import type { GameKey } from "@/lib/games";
import StageDiagram from "./StageDiagram";

// Melee's stages as the game draws them, cropped to the stage from the pictures the Arcade uses (560 x 315, about 20 KB each).
// They aren't in the public copy of the code; the drawing underneath shows there, and for every other game.
const MELEE_PLATES: Record<string, string> = {
  battlefield: "battlefield",
  "final destination": "fd",
  "yoshis story": "yoshis",
  "fountain of dreams": "fountain",
  "pokemon stadium": "stadium",
  "dream land": "dreamland",
};

/** A stage to look at: the game's own picture where there is one, else our drawing of its platforms. Decorative. */
export default function StagePlate({ name, game }: { name: string; game?: GameKey }) {
  const plate = game === "melee" ? MELEE_PLATES[stageKey(name)] : undefined;
  return (
    <span aria-hidden="true" className="stage-plate">
      <StageDiagram name={name} className="stage-plate-drawing" />
      {plate && <span className="stage-plate-photo" style={{ backgroundImage: `url(/outlines/melee/stages/plates/${plate}.webp)` }} />}
    </span>
  );
}
