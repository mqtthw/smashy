// The practice glance window (docs/practice-tool-plan.md): cues and notes for between games. Static.
import type { Metadata } from "next";
import PracticeGlance from "@/components/practice/PracticeGlance";

export const metadata: Metadata = { title: "Practice glance", robots: { index: false } };

export default function PracticeGlancePage() {
  return <PracticeGlance />;
}
