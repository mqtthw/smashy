// The practice tool (docs/practice-tool-plan.md, Matthew 2026-12-09): a player's own goals, routines and log, with a
// timer for a second monitor and a glance window for between games. A static page: the plan is read in the browser
// (from the account, or this device for guests), so visits cost no server time.
import type { Metadata } from "next";
import PracticeApp from "@/components/practice/PracticeApp";
import { pageMeta } from "@/lib/siteMeta";

export const metadata: Metadata = pageMeta(
  "Practice",
  "Set your own Smash goals and routines, time your practice on a second monitor, keep a log and get a daily reminder. Starting points for anyone who doesn't know where to begin.",
);

export default function PracticePage() {
  return <PracticeApp />;
}
