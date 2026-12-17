"use client";
// Shows its children on the website only, never inside the iPhone or Android app (round 1540: the donate
// links; Apple's and Google's rules limit payment links in apps). Nothing is drawn on the server, which
// can't tell yet, so the apps never flash it. Same idea as GetTheApp.
import { useSyncExternalStore, type ReactNode } from "react";
import { inNativeApp } from "@/lib/nativeApp";

const noop = () => () => {};

export default function WebOnly({ children }: { children: ReactNode }) {
  const onWeb = useSyncExternalStore(noop, () => !inNativeApp(), () => false);
  return onWeb ? <>{children}</> : null;
}
