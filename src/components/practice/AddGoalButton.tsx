"use client";
// "+ Add as a goal" from elsewhere on Smashy (replay stats, matchup pages): puts a goal in the practice tool, in
// the player's language, with a link back to where it came from. The player can reword it there. Nothing is read
// until it's pressed, so the pages it sits on don't load the practice plan for every visit.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { MessageKey, Values } from "@/lib/i18n/core";
import { ensureLoaded } from "@/lib/practiceStore";
import { addGoal } from "./GoalsTab";

export default function AddGoalButton({ k, values, link, className = "btn btn-sm btn-outline" }: { k: MessageKey; values?: Values; link: string; className?: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "added" | "full">("idle");
  if (state === "added") return <Link href="/practice#goals" className="text-meta link"><Icon name="check" /> {t("practice.link.added")}</Link>;
  return (
    <span className="inline-flex flex-col gap-0.5">
      <button
        type="button"
        className={className}
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          await ensureLoaded();
          setState(addGoal({ text: t(k, values), link }) ? "added" : "full");
        }}
      >
        + {t("practice.link.addGoal")}
      </button>
      {state === "full" && <span className="text-meta text-danger">{t("practice.goals.full", { n: 12 })}</span>}
    </span>
  );
}
