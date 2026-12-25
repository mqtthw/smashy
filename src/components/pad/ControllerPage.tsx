"use client";
// smashy.gg/controller (round 1395): plugging in a GameCube controller (or any other), seeing it read live, and setting
// up one Smashy doesn't know. Everything is read in the browser (lib/controllerHub.ts); nothing is sent anywhere.
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/base";
import { canHid, claim, HELPER_DOWNLOAD, helperMissing, helperStatus, rumble, setHelperOn, connectAdapter, controllers, hubVersion, listen, onHubChange, openAdapters, saveLayout, savedLayouts, type ConnectResult, type Controller } from "@/lib/controllerHub";
import { padKey, type GC, type PadLayout } from "@/lib/gcController";
import { addToLayout, atRest, EMPTY_LAYOUT, SETUP_STEPS, seen, type Raw, type SetupStep } from "@/lib/padSetup";

const KNOWN: Record<Controller["known"], MessageKey> = {
  adapter: "ui.ctl.how.adapter",
  known: "ui.ctl.how.known",
  standard: "ui.ctl.how.standard",
  saved: "ui.ctl.how.saved",
  guess: "ui.ctl.how.guess",
};

const noChange = () => () => {};

const stepKey = (s: SetupStep): MessageKey => (s.kind === "button" ? `ui.ctl.step.${s.button}` : `ui.ctl.step.${s.what === "stick" ? "s" : "c"}${s.way === "right" ? "r" : "u"}`) as MessageKey;

/** A GameCube controller drawn from above: lit where pressed, the sticks where they are pushed, L and R filling. */
export function GCPicture({ gc }: { gc: GC }) {
  const on = (b: boolean) => (b ? "var(--brand)" : "var(--surface)");
  const knob = (x: number, y: number, cx: number, cy: number, r: number) => ({ cx: cx + x * r, cy: cy - y * r });
  const main = knob(gc.sx, gc.sy, 70, 72, 18);
  const c = knob(gc.cx, gc.cy, 190, 122, 12);
  return (
    <svg viewBox="0 0 300 170" className="w-full max-w-sm" role="img" aria-label="GameCube controller">
      <path d="M40 30 Q150 12 260 30 Q300 60 285 130 Q270 165 235 150 Q215 135 195 140 L105 140 Q85 135 65 150 Q30 165 15 130 Q0 60 40 30Z" fill="var(--panel)" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      {/* L and R: the bar fills as far as they're pressed, the outline lights on the click. */}
      <rect x="30" y="6" width="70" height="12" rx="6" fill="var(--surface)" stroke={gc.l ? "var(--brand)" : "var(--line)"} strokeWidth="2" />
      <rect x="30" y="6" width={70 * gc.la} height="12" rx="6" fill="var(--brand)" opacity="0.7" />
      <rect x="200" y="6" width="70" height="12" rx="6" fill="var(--surface)" stroke={gc.r ? "var(--brand)" : "var(--line)"} strokeWidth="2" />
      <rect x="200" y="6" width={70 * gc.ra} height="12" rx="6" fill="var(--brand)" opacity="0.7" />
      <rect x="205" y="24" width="52" height="9" rx="4.5" fill={on(gc.z)} stroke="var(--line)" />
      <text x="231" y="31.5" fontSize="7" textAnchor="middle" fill="currentColor">Z</text>
      {/* Main stick */}
      <circle cx="70" cy="72" r="28" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" />
      <circle {...main} r="11" fill="currentColor" opacity="0.7" />
      {/* D-pad */}
      <g transform="translate(108 122)">
        <rect x="-5" y="-17" width="10" height="12" fill={on(gc.up)} stroke="var(--line)" />
        <rect x="-5" y="5" width="10" height="12" fill={on(gc.down)} stroke="var(--line)" />
        <rect x="-17" y="-5" width="12" height="10" fill={on(gc.left)} stroke="var(--line)" />
        <rect x="5" y="-5" width="12" height="10" fill={on(gc.right)} stroke="var(--line)" />
      </g>
      <circle cx="150" cy="78" r="6" fill={on(gc.start)} stroke="var(--line)" />
      {/* A, B, X, Y */}
      <circle cx="225" cy="72" r="14" fill={gc.a ? "#22c38e" : "var(--surface)"} stroke="#22c38e" strokeWidth="2" />
      <text x="225" y="76" fontSize="11" textAnchor="middle" fill="currentColor">A</text>
      <circle cx="203" cy="88" r="8" fill={gc.b ? "#e5484d" : "var(--surface)"} stroke="#e5484d" strokeWidth="2" />
      <text x="203" y="91" fontSize="8" textAnchor="middle" fill="currentColor">B</text>
      <ellipse cx="250" cy="66" rx="7" ry="12" fill={on(gc.x)} stroke="var(--line)" strokeWidth="2" />
      <text x="250" y="69" fontSize="8" textAnchor="middle" fill="currentColor">X</text>
      <ellipse cx="222" cy="48" rx="12" ry="7" fill={on(gc.y)} stroke="var(--line)" strokeWidth="2" />
      <text x="222" y="51" fontSize="8" textAnchor="middle" fill="currentColor">Y</text>
      {/* C-stick */}
      <circle cx="190" cy="122" r="20" fill="none" stroke="#e9b10a" strokeWidth="2" />
      <circle {...c} r="8" fill="#e9b10a" />
    </svg>
  );
}

/** The set-up: one step at a time, read from the controller being set up; Start is one of the steps, so it's claimed. */
function Setup({ pad, done }: { pad: Controller; done: (saved: boolean) => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [waiting, setWaiting] = useState(true); // waiting for the controller to be let go before the next step
  const state = useRef({ i: 0, waiting: true, base: null as Raw | null, layout: { ...EMPTY_LAYOUT } as PadLayout, peak: 0, axis: -1, sign: 1 });
  const next = (layout: PadLayout) => {
    const s = state.current;
    s.layout = layout;
    s.i++;
    s.waiting = true;
    s.peak = 0;
    s.axis = -1;
    setI(s.i);
    setWaiting(true);
    if (s.i >= SETUP_STEPS.length) {
      saveLayout(pad.id ?? pad.key, s.layout);
      done(true);
    }
  };
  const onNext = useRef(next);
  useEffect(() => {
    onNext.current = next;
  });
  useEffect(() => {
    const release = claim(true);
    const stop = listen("game", () => {
      const s = state.current;
      const now = controllers().find((c) => c.key === pad.key)?.raw;
      if (!now || s.i >= SETUP_STEPS.length) return;
      // The resting reading everything is measured from, taken once no button is held (not the A that opened this).
      if (!s.base) {
        if (now.buttons.some((v) => v >= 0.5)) return;
        s.base = now;
      }
      if (s.waiting) {
        if (atRest(s.base, now)) {
          s.waiting = false;
          setWaiting(false);
        }
        return;
      }
      const step = SETUP_STEPS[s.i];
      // A stick being pushed: keep reading it until it's let go, for how far it reaches.
      if (s.axis >= 0) {
        const d = now.axes[s.axis] - (s.base.axes[s.axis] ?? 0);
        if (Math.abs(d) > 0.3) {
          s.peak = Math.max(s.peak, Math.abs(d));
          return;
        }
        onNext.current(addToLayout(s.layout, step, { axis: s.axis, by: s.sign * s.peak }, s.peak));
        return;
      }
      const got = seen(step, s.base, now);
      if (!got) return;
      if ("axis" in got && step.kind === "axis") {
        s.axis = got.axis;
        s.sign = Math.sign(got.by) || 1;
        s.peak = Math.abs(got.by);
        return;
      }
      onNext.current(addToLayout(s.layout, step, got));
    });
    return () => {
      stop();
      release();
    };
  }, [pad.key, pad.id]);
  const step = SETUP_STEPS[Math.min(i, SETUP_STEPS.length - 1)];
  return (
    <div className="card flex flex-col gap-2 p-3" aria-live="polite">
      <p className="text-meta text-muted">
        {i + 1} / {SETUP_STEPS.length}
      </p>
      <p className="font-bold">{waiting && i > 0 ? t("ui.ctl.letGo") : t(step.kind === "button" ? "ui.ctl.press" : "ui.ctl.push", { what: t(stepKey(step)) })}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm btn-outline" onClick={() => next(state.current.layout)}>
          {t("ui.ctl.skip")}
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => done(false)}>
          {t("ui.ctl.cancel")}
        </button>
      </div>
    </div>
  );
}

function PadCard({ pad }: { pad: Controller }) {
  const t = useT();
  const [setting, setSetting] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [noRumble, setNoRumble] = useState(false);
  const name = pad.source === "browser" ? pad.name : t("ui.ctl.adapterPort", { n: pad.port + 1 });
  const mine = pad.id ? !!savedLayouts()[padKey(pad.id)] : false;
  return (
    <li className="card flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold">{name}</h3>
        <span className={`text-meta ${pad.known === "guess" ? "text-danger" : "text-muted"}`}>{t(KNOWN[pad.known])}</span>
      </div>
      <GCPicture gc={pad.gc} />
      {!setting && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setNoRumble(!rumble(pad.key))}>
            {t("ui.ctl.rumble")}
          </button>
          {noRumble && <span role="status" className="self-center text-meta text-muted">{t("ui.ctl.noRumble")}</span>}
        </div>
      )}
      {pad.source === "browser" && !setting && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => {
              setSavedNote(false);
              setSetting(true);
            }}
          >
            {t("ui.ctl.setup")}
          </button>
          {mine && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => pad.id && saveLayout(pad.id, null)}>
              {t("ui.ctl.forget")}
            </button>
          )}
        </div>
      )}
      {setting && (
        <Setup
          pad={pad}
          done={(saved) => {
            setSetting(false);
            setSavedNote(saved && !!pad.id && !!savedLayouts()[padKey(pad.id)]);
          }}
        />
      )}
      {savedNote && <p role="status" className="cheer text-meta text-success">{t("ui.ctl.saved")}</p>}
    </li>
  );
}

const SITE: [string, MessageKey][] = [
  ["◎ ✚", "ui.pad.move"],
  ["A", "ui.pad.a"],
  ["B", "ui.pad.b"],
  ["C", "ui.pad.c"],
  ["L R", "ui.pad.lr"],
  ["X", "ui.pad.x"],
  ["Y", "ui.pad.y"],
  ["Start", "ui.pad.start"],
];

export default function ControllerPage() {
  const t = useT();
  // -1 while the server draws the page and while it hydrates, so both draw the same thing.
  const live = useSyncExternalStore(onHubChange, hubVersion, () => -1) >= 0;
  // Redraw every screen frame while controllers are connected, so the picture moves.
  const [, setTick] = useState(0);
  useEffect(() => listen("nav", () => setTick((n) => (n + 1) % 1e6)), []);
  useEffect(() => listen("game", () => setTick((n) => (n + 1) % 1e6)), []);
  const [result, setResult] = useState<ConnectResult | null>(null);
  // Whether this browser can read the adapter directly (null before the page is in the browser).
  const hid = useSyncExternalStore(noChange, canHid, () => null);
  const can = { hid: !!hid, ready: hid !== null };
  const pads = live ? controllers() : [];
  const adapters = live ? openAdapters() : [];
  const [connecting, setConnecting] = useState(false);
  const connect = async () => {
    setConnecting(true);
    setResult(null);
    try {
      setResult(await connectAdapter());
    } finally {
      setConnecting(false);
    }
  };
  // The Smashy helper (rounds 1418, 1421): for Windows, where Slippi's driver keeps browsers away from the adapter.
  const helper = live ? helperStatus() : "off";
  const helperOn = helper === "ok" || helper === "none" || helper === "busy" || helper === "slippi";
  // Always on the page as one folded line, open for whoever uses it (round 1625): it used to appear a moment after the
  // page, only on Windows, and push everything under it down.
  const wantsHelper = live && (helper !== "off" || location.hash === "#helper" || /Windows/.test(navigator.userAgent));
  const [helperOpen, setHelperOpen] = useState<boolean | null>(null);
  const showHelper = helperOpen ?? (live && (helper !== "off" || location.hash === "#helper"));
  // Re-draw a few seconds after Turn on, to say so if the helper never answered.
  useEffect(() => {
    if (helper !== "looking") return;
    const id = setInterval(() => setTick((n) => (n + 1) % 1e6), 1000);
    return () => clearInterval(id);
  }, [helper]);

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="ctl-now" className="flex flex-col gap-2">
        <h2 id="ctl-now" className="font-display text-lg">{t("ui.ctl.connected")}</h2>
        {pads.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {pads.map((p) => (
              <PadCard key={p.key} pad={p} />
            ))}
          </ul>
        ) : (
          <p className="text-muted">{adapters.length ? t("ui.ctl.adapterEmpty") : t("ui.ctl.none")}</p>
        )}
      </section>

      <section aria-labelledby="ctl-plug" className="flex flex-col gap-3">
        <h2 id="ctl-plug" className="font-display text-lg">{t("ui.ctl.plug")}</h2>
        <div className="card flex flex-col gap-2 p-3">
          <h3 className="font-bold">{t("ui.ctl.official")}</h3>
          <p className="text-sm">{t("ui.ctl.officialBody")}</p>
          {can.ready && !can.hid ? (
            <p className="text-sm text-danger">{t("ui.ctl.noHid")}</p>
          ) : (
            <div>
              <button type="button" className="btn btn-md btn-primary" disabled={connecting} onClick={connect}>
                {t("ui.ctl.connect")}
              </button>
            </div>
          )}
          <p className="text-meta text-muted">{t("ui.ctl.zadig")}</p>
          <p className="text-meta text-muted">{t("ui.ctl.linux")}</p>
          {result && (
            <p role="status" className={`text-sm ${result === "connected" ? "text-success" : "text-danger"}`}>
              {t(`ui.ctl.result.${result}` as MessageKey)}
            </p>
          )}
        </div>
          <details id="helper" className={`card scroll-mt-20 p-3 ${wantsHelper ? "" : "max-sm:hidden"}`} open={showHelper} onToggle={(e) => setHelperOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer font-bold"><h3 className="inline">{t("ui.ctl.helper.title")}</h3></summary>
            <div className="mt-2 flex flex-col gap-2">
            <p className="text-sm">{t("ui.ctl.helper.body")}</p>
            <div>
              <button type="button" className={`btn btn-md ${helperOn ? "btn-outline" : "btn-primary"}`} onClick={() => setHelperOn(!helperOn)}>
                {t(helperOn ? "ui.ctl.helper.off" : "ui.ctl.helper.on")}
              </button>
            </div>
            {helperMissing() && <p role="alert" className="text-sm text-danger">{t("ui.ctl.helper.missing")}</p>}
            <p className="text-meta text-muted">
              <a className="link" href={HELPER_DOWNLOAD}>
                {t("ui.ctl.helper.download")}
              </a>{" "}
              {t("ui.ctl.helper.install")}
            </p>
            {helper !== "off" && (
              <p role="status" className={`text-sm ${helper === "ok" ? "text-success" : "text-muted"}`}>
                {t(`ui.ctl.helper.${helper}` as MessageKey)}
              </p>
            )}
            </div>
          </details>
        <div className="card flex flex-col gap-1 p-3">
          <h3 className="font-bold">{t("ui.ctl.pc")}</h3>
          <p className="text-sm">{t("ui.ctl.pcBody")}</p>
        </div>
        <div className="card flex flex-col gap-1 p-3">
          <h3 className="font-bold">{t("ui.ctl.other")}</h3>
          <p className="text-sm">{t("ui.ctl.otherBody")}</p>
        </div>
      </section>

      <section aria-labelledby="ctl-use" className="flex flex-col gap-2">
        <h2 id="ctl-use" className="font-display text-lg">{t("ui.ctl.site")}</h2>
        <dl className="pad-keys">
          {SITE.map(([k, what]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{t(what)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">{t("ui.ctl.typing")}</p>
        <h2 className="mt-2 font-display text-lg">{t("ui.ctl.arcade")}</h2>
        <p className="text-sm">
          {t("ui.ctl.arcadeBody")}{" "}
          <Link href="/arcade" className="link">
            {t("ui.ctl.arcadeLink")}
          </Link>
        </p>
        <p className="text-meta text-muted">
          {t("ui.ctl.tell")}{" "}
          <Link href="/help?kind=feedback#send" className="link">
            {t("ui.ctl.tellLink")}
          </Link>
        </p>
      </section>
    </div>
  );
}
