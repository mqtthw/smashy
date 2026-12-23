"use client";

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import LiveReportButton from "@/components/play/LiveReportButton";
import { useT } from "@/lib/i18n/client";
import { MESSAGE_REACTIONS } from "@/lib/messageReactions";
import { useDismiss } from "@/lib/useDismiss";

/**
 * Reply, react, and unsend or report, under one message. They show on hover or keyboard focus with a mouse, and
 * always on touch screens (which have no hover). The reactions open from the whole row (its parent is `relative`),
 * so they stay on the screen however far along the row their button is.
 */
export default function MessageActions({ messageId, mine, canSend, onReply, onReact, onUnsend }: {
  messageId: string;
  mine: boolean;
  canSend: boolean;
  onReply: () => void;
  onReact: (emoji: string) => void;
  onUnsend: () => void;
}) {
  const t = useT();
  const [picking, setPicking] = useState(false);
  const box = useDismiss<HTMLSpanElement>(picking, () => setPicking(false));
  const button = "grid min-h-6 min-w-7 place-items-center rounded-[2px] text-base hover:bg-surface-2 hover:text-foreground [@media(hover:none)]:min-h-10 [@media(hover:none)]:min-w-10";
  return (
    <span ref={box} className={`flex flex-wrap items-center gap-x-1 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 ${picking ? "" : "opacity-0"}`}>
      {canSend && (
        <>
          <button
            type="button"
            onClick={() => setPicking(!picking)}
            className={button}
            aria-label={t("play.msg.react")}
            title={t("play.msg.react")}
            aria-expanded={picking}
          >
            <Icon name="smile" />
          </button>
          {picking && (
            <span className={`menu-pop-up absolute bottom-full z-10 mb-1 pop-panel flex px-1.5 ${mine ? "right-0" : "left-0"}`}>
              {MESSAGE_REACTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => {
                    setPicking(false);
                    box.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus(); // the picker goes away under the finger
                    onReact(e);
                  }}
                  aria-label={t("play.msg.reactWith", { emoji: e })}
                  className="h-10 w-10 text-xl hover:bg-surface-2"
                >
                  {e}
                </button>
              ))}
            </span>
          )}
          <button type="button" onClick={onReply} className={button} aria-label={t("play.msg.replyLabel")} title={t("play.msg.reply")}>
            <Icon name="reply" />
          </button>
        </>
      )}
      {mine ? (
        <button type="button" onClick={onUnsend} className={`${button} hover:text-danger`} aria-label={t("play.msg.unsend")} title={t("play.msg.unsend")}><Icon name="trash" /></button>
      ) : (
        <LiveReportButton kind="message" targetId={messageId} above className="min-h-6 px-1 text-xs [@media(hover:none)]:min-h-10 text-muted hover:text-brand" />
      )}
    </span>
  );
}
