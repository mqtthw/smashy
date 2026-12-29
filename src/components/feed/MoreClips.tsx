"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/** The rest of a week's clips, behind "Show 4 more": their players aren't loaded until then. */
export default function MoreClips({ n, children }: { n: number; children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (open) list.current?.focus({ preventScroll: true }); // the button that was pressed is gone
  }, [open]);
  if (open) return <ol ref={list} tabIndex={-1} className="outline-none">{children}</ol>;
  return (
    <button type="button" onClick={() => setOpen(true)} className="-mx-2 mt-1 px-2 py-1.5 text-sm font-semibold text-brand hover:underline pointer-coarse:min-h-10">
      {t("common.showMore", { n })}
    </button>
  );
}
