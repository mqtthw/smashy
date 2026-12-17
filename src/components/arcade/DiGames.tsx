"use client";
// DI survival's two games (round 1394): Melee's (DiSurvival) and Ultimate's (UltDi), picked above the screen and
// remembered in this browser. The page stays fixed; Ultimate's game is only downloaded when it's picked.
import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Picker } from "@/components/arcade/ArcadeBits";
import DiSurvival from "@/components/arcade/DiSurvival";
import { useT } from "@/lib/i18n/client";
import { useStoredState } from "@/lib/useStoredState";

const holder = () => <div className="card w-full" style={{ aspectRatio: "640 / 440" }} />;
const UltDi = dynamic(() => import("@/components/arcade/UltDi"), { ssr: false, loading: holder });
const noop = () => () => {};
const askedGame = () => {
  const asked = new URLSearchParams(location.search).get("game");
  return asked === "melee" || asked === "ultimate" ? asked : null;
};

export default function DiGames() {
  const t = useT();
  const [stored, setGame] = useStoredState("arcade.di.game", "melee");
  // Round 1561: neither game is put on the page until this browser's choice (or the link's) is known. The page is built
  // with no browser storage, so it used to start Melee's game for everyone and swap to Ultimate's a moment later, and
  // in that moment Melee's game downloaded its two fighters (about 330 KB) for nothing on every Ultimate visit.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const asked = useSyncExternalStore(noop, askedGame, () => null);
  const [linkWins, setLinkWins] = useState(true); // until the player picks a game themselves
  const game = ((linkWins ? asked : null) ?? stored) === "ultimate" ? "ultimate" : "melee";
  const pick = (next: string) => {
    setLinkWins(false);
    setGame(next);
  };
  // A link that names the game (the Arcade's Melee and Ultimate shelves, round 1539) picks it, and it's remembered.
  useEffect(() => {
    const asked = new URLSearchParams(location.search).get("game");
    if (asked === "melee" || asked === "ultimate") setGame(asked);
  }, [setGame]);
  return (
    <div className="flex flex-col gap-3">
      <Picker label={t("history.arcade.di.game")} options={[{ key: "melee", label: "Melee" }, { key: "ultimate", label: "Ultimate" }]} value={game} onPick={pick} />
      {!ready ? holder() : game === "ultimate" ? <UltDi /> : <DiSurvival />}
    </div>
  );
}
