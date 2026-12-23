"use client";
// "Check for new sets" beside "Set by set" (round 1625): it was a line telling people to reload the page.
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function CheckSets({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" aria-disabled={pending} aria-busy={pending} onClick={() => !pending && start(() => router.refresh())} className="btn btn-sm btn-outline ml-auto shrink-0">
      {label}
    </button>
  );
}
