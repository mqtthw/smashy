// The trainers' link-preview pictures, drawn for tools/arcade-cards to save (round 1106, components/arcade/CardShots).
// Only on a dev server: on the live site this address isn't there.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CardShots from "@/components/arcade/CardShots";

export const metadata: Metadata = { title: "Arcade card pictures", robots: { index: false, follow: false } };

export default function CardShotsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <CardShots />;
}
