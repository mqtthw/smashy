"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * For a full window (<dialog>) that is on the page only while it's open: opens it, and closes it again when its
 * page is left. Next keeps the page you leave in the document, hidden, and a window left open in there blocks every
 * tap on the page you went to. Put the returned ref on the <dialog>, and its onClose through onlyWhenClosed.
 */
export function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  // A layout effect: React runs its cleanup the moment the page is hidden, before the next one can be tapped.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return ref;
}

/**
 * The "close" event arrives a moment after the closing. In development React runs the effect above twice, so by then
 * the window is open again: that one is ignored.
 */
export const onlyWhenClosed = (onClose: () => void) => (e: { currentTarget: { open: boolean } }) => {
  if (!e.currentTarget.open) onClose();
};
