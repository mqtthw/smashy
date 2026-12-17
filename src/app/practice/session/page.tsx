// The practice timer (docs/practice-tool-plan.md): full screen, for a second monitor. Static; runs in the browser.
import type { Metadata } from "next";
import PracticeTimer from "@/components/practice/PracticeTimer";

export const metadata: Metadata = { title: "Practice timer", robots: { index: false } };

export default function PracticeSessionPage() {
  return <PracticeTimer />;
}
