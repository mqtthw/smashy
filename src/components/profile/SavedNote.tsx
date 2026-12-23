"use client";
import { useEffect } from "react";
import { showToast } from "@/components/ui/Toaster";

/** Says "Profile saved" after Edit profile sends you to your page, then tidies the address so a reload stays quiet. */
export default function SavedNote({ text }: { text: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("saved")) return;
    url.searchParams.delete("saved");
    window.history.replaceState(null, "", url.pathname + url.search);
    window.scrollTo({ top: 0, behavior: "instant" }); // Save sits at the bottom of a long form, and the page opened that far down
    showToast(text);
  }, [text]);
  return null;
}
