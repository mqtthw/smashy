"use client";

import { useRef, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";

/**
 * The room's chat, folded to its heading while there's nothing in it (round 1668: an empty chat box was the biggest
 * thing on the page). Opening it goes to the newest message, which a folded box can't scroll to.
 */
export default function ChatFold({ heading, open, children }: { heading: string; open: boolean; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  return (
    <details
      ref={box}
      open={open}
      onToggle={() => {
        const log = box.current?.open ? box.current.querySelector('[role="log"]') : null;
        if (log) log.scrollTop = log.scrollHeight;
      }}
      className="card play-more play-chat mx-4 my-3"
    >
      <summary><h2 className="font-bold">{heading}</h2> <Icon name="chevronDown" /></summary>
      {children}
    </details>
  );
}
