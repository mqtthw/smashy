"use client";
// The Arcade trainers' controller (round 1358; on lib/controllerHub.ts since round 1395, which reads GameCube adapters
// and every other controller). While a trainer is on the page it has the controller; Start hands it to the page and
// back. Each screen frame the game gets the reading and the one before it. Returns whether a controller is connected,
// for a line saying what its buttons do.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { toPad, type Pad } from "@/lib/gamepad";
import { claim, controllers, hubVersion, listen, onHubChange } from "@/lib/controllerHub";

export function usePad(onFrame: (now: Pad, was: Pad, at: number) => void): boolean {
  const handler = useRef(onFrame);
  useEffect(() => {
    handler.current = onFrame;
  });
  useEffect(() => {
    const release = claim();
    const stop = listen("game", (now, was, at) => handler.current(toPad(now), toPad(was), at));
    return () => {
      stop();
      release();
    };
  }, []);
  useSyncExternalStore(onHubChange, hubVersion, () => 0);
  return typeof window !== "undefined" && controllers().length > 0;
}
