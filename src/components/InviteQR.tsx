"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { useT } from "@/lib/i18n/client";
import { onlyWhenClosed, useModalDialog } from "@/lib/useModalDialog";

/**
 * "QR code" button: shows a big QR code for an invite link, so someone at a local can scan it off
 * your phone. Made in the browser; nothing is sent anywhere.
 */
export default function InviteQR({ code, usesLeft = 1, anyone = false }: { code: string; usesLeft?: number; anyone?: boolean }) {
  const t = useT();
  const [svg, setSvg] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  const open = async () => {
    const link = `${window.location.origin}/invite/${code}`;
    setUrl(link);
    setSvg(await QRCode.toString(link, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }));
  };

  return (
    <>
      <button type="button" onClick={open} className="btn btn-sm btn-ghost">{t("people.qr.button")}</button>
      {svg && (
        <QrWindow svg={svg} url={url} onClose={() => setSvg(null)}>
          {anyone ? t("people.qr.anyone") : usesLeft > 1 ? t("people.qr.many", { n: usesLeft }) : t("people.qr.once")}
        </QrWindow>
      )}
    </>
  );
}

function QrWindow({ svg, url, onClose, children }: { svg: string; url: string; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  const dialog = useModalDialog();
  return (
    <dialog
      ref={dialog}
      onClose={onlyWhenClosed(onClose)}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      aria-label={t("people.qr.aria")}
      className="m-auto w-80 max-w-[calc(100vw-2rem)] card-cut p-5 text-foreground"
    >
      <h2 className="mb-1 font-bold">{t("people.qr.title")}</h2>
      <p className="mb-3 text-meta text-muted">{children}</p>
      {/* The QR code is generated locally from the invite link (safe markup from the qrcode library). */}
      <div className="mx-auto w-full max-w-64 rounded-[3px] bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="mt-3 break-all text-center font-mono text-xs text-muted">{url}</p>
      <button type="button" onClick={() => dialog.current?.close()} className="btn btn-sm btn-outline mt-4 w-full">{t("people.qr.done")}</button>
    </dialog>
  );
}
