"use client";
// Using the site with a controller (round 1395): on every page, whenever an Arcade trainer doesn't have the
// controller (lib/controllerHub.ts). Nothing happens until a controller is used.
//
// Stick or d-pad: move between links and buttons (held, it repeats; where there's nothing that way it scrolls).
// A: press. B: close what's open, or go back. C-stick: scroll. L and R: the tab before and after (a page's tab row).
// X: back to the top. Y: search. Start: what the buttons do. On a text box, A opens a keyboard on the screen.
// A mouse, a touch or a key hides the controller's focus ring again.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/base";
import { controllers, hubVersion, inMenu, listen, onHubChange } from "@/lib/controllerHub";
import { DEADZONE, direction, pressed } from "@/lib/gcController";
import { firstOnScreen, nextBox, repeatStep, type Box, type Dir } from "@/lib/padNav";
import { showToast } from "@/components/ui/Toaster";

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
const TYPING = /^(text|search|email|url|tel|password|number)$/;

/** Where the controller moves: an open dialog or pop-up when there is one, else the whole page. */
function scope(): ParentNode {
  const dialogs = [...document.querySelectorAll<HTMLElement>('dialog[open], [aria-modal="true"]')].filter(shown);
  return dialogs[dialogs.length - 1] ?? document;
}

function shown(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.pointerEvents !== "none";
}

function focusables(): HTMLElement[] {
  return [...scope().querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !(el as HTMLButtonElement).disabled && shown(el));
}

const box = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};
const onScreen = (b: Box) => b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;

/** Shows the focus, keeping it clear of the bars at the top and bottom of the screen. */
function focusOn(el: HTMLElement) {
  el.focus({ preventScroll: true });
  const b = box(el);
  if (b.top < 72 || b.bottom > innerHeight - 88) el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
}

/** The scrollable box around the focus that can still scroll that way, or the page. */
function scroller(from: Element | null, vertical: boolean, by: number): Element | null {
  for (let el = from?.parentElement ?? null; el && el !== document.body; el = el.parentElement) {
    const s = getComputedStyle(el);
    const can = vertical ? /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 : /(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if (!can) continue;
    const room = vertical ? (by > 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop) : by > 0 ? el.scrollWidth - el.clientWidth - el.scrollLeft : el.scrollLeft;
    if (room > 1) return el;
  }
  return null;
}

/** Types into a box the way a keyboard does, so the page's own code hears it. */
function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const pressKey = (el: Element, key: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));

/** Gives the box its own phone keyboard back. */
function endTyping(el: HTMLInputElement | HTMLTextAreaElement) {
  if (el.dataset.padMode === undefined) return;
  const mode = el.dataset.padMode;
  if (mode) el.setAttribute("inputmode", mode);
  else el.removeAttribute("inputmode");
  delete el.dataset.padMode;
}

const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl'", "zxcvbnm-.@"];
type KeyCap = { k: string; wide?: boolean };
const BOTTOM: KeyCap[] = [{ k: "shift" }, { k: "space", wide: true }, { k: "back" }, { k: "done" }];

const HELP: [string, MessageKey][] = [
  ["◎ ✚", "ui.pad.move"],
  ["A", "ui.pad.a"],
  ["B", "ui.pad.b"],
  ["C", "ui.pad.c"],
  ["L R", "ui.pad.lr"],
  ["X", "ui.pad.x"],
  ["Y", "ui.pad.y"],
  ["Start", "ui.pad.start"],
];

export default function PadNav() {
  const t = useT();
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const [typing, setTyping] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [kbAt, setKbAt] = useState({ row: 1, col: 0 });
  const [shift, setShift] = useState(false);
  useSyncExternalStore(onHubChange, hubVersion, () => 0);
  const menu = typeof window !== "undefined" && inMenu();

  // What each frame's handler needs, kept current without starting the listener again.
  const live = useRef({ help, typing, kbAt, shift, router, t });
  useEffect(() => {
    live.current = { help, typing, kbAt, shift, router, t };
  });
  const held = useRef<{ dir: Dir | null; since: number; last: number }>({ dir: null, since: 0, last: 0 });
  const greeted = useRef(false);

  // Using a mouse, touch or keyboard again hides the controller's focus ring.
  useEffect(() => {
    const off = () => document.documentElement.removeAttribute("data-pad");
    window.addEventListener("pointerdown", off, { passive: true });
    window.addEventListener("mousemove", off, { passive: true });
    const key = (e: KeyboardEvent) => e.isTrusted && off();
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", off);
      window.removeEventListener("mousemove", off);
      window.removeEventListener("keydown", key);
    };
  }, []);

  useEffect(() => {
    const step = (dir: Dir) => {
      const all = focusables();
      const active = document.activeElement as HTMLElement | null;
      const from = active && all.includes(active) ? active : null;
      // Nothing focused yet: the first thing on the screen.
      if (!from) {
        const i = firstOnScreen(all.map(box), innerHeight);
        if (i >= 0) focusOn(all[i]);
        else if (dir === "up" || dir === "down") window.scrollBy({ top: (dir === "down" ? 1 : -1) * innerHeight * 0.6, behavior: "smooth" });
        return;
      }
      const others = all.filter((el) => el !== from && !from.contains(el) && !el.contains(from));
      const boxes = others.map(box);
      const fromBox = box(from);
      // Scrolled away from the focus: carry on from it, among what is on the screen now.
      if (!onScreen(fromBox)) {
        const shownNow = boxes.map((b, i) => (onScreen(b) ? i : -1)).filter((i) => i >= 0);
        const pick = (aligned: boolean) => nextBox(fromBox, shownNow.map((i) => boxes[i]), dir, aligned);
        const j = pick(true) >= 0 ? pick(true) : pick(false);
        if (j >= 0) return focusOn(others[shownNow[j]]);
      }
      const near = (i: number) => i >= 0 && boxes[i].top < innerHeight * 1.6 && boxes[i].bottom > -innerHeight * 0.6;
      // 1. What lines up that way.
      const lined = nextBox(fromBox, boxes, dir, true);
      if (near(lined)) return focusOn(others[lined]);
      // 2. The nearest that way on the screen in the same part of the page (a link earlier in a sentence; not the sidebar).
      const part = (el: Element) => el.closest('main, nav, aside, header, footer, dialog, [role="dialog"]');
      const mine = part(from);
      const same = others.map((el, i) => (part(el) === mine && onScreen(boxes[i]) ? i : -1)).filter((i) => i >= 0);
      const k = nextBox(fromBox, same.map((i) => boxes[i]), dir);
      if (k >= 0) return focusOn(others[same[k]]);
      // 3. Scroll that way while there is more.
      const vertical = dir === "up" || dir === "down";
      const by = dir === "down" || dir === "right" ? 1 : -1;
      const s = scroller(from, vertical, by);
      if (s) {
        s.scrollBy(vertical ? { top: by * s.clientHeight * 0.6, behavior: "smooth" } : { left: by * s.clientWidth * 0.6, behavior: "smooth" });
        return;
      }
      const room = vertical ? (by > 0 ? document.documentElement.scrollHeight - innerHeight - scrollY : scrollY) : 0;
      if (room > 4) {
        window.scrollBy({ top: by * Math.min(room, innerHeight * 0.6), behavior: "smooth" });
        return;
      }
      // 4. At the end: whatever is nearest that way.
      const any = nextBox(fromBox, boxes, dir);
      if (near(any)) focusOn(others[any]);
    };

    const activate = (el: HTMLElement | null) => {
      if (!el || el === document.body) {
        step("down");
        return;
      }
      if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TYPING.test(el.type))) {
        if (el.readOnly) return;
        // No phone keyboard over the controller's own (touch screens only: elsewhere there's none to hide).
        if (navigator.maxTouchPoints > 0) {
          el.dataset.padMode = el.getAttribute("inputmode") ?? "";
          el.setAttribute("inputmode", "none");
        }
        setKbAt({ row: 1, col: 0 });
        setShift(false);
        setTyping(el);
        return;
      }
      if (el instanceof HTMLSelectElement) {
        el.selectedIndex = (el.selectedIndex + 1) % Math.max(1, el.options.length);
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      el.click();
    };

    const back = () => {
      const target = document.activeElement ?? document.body;
      const dialog = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].pop();
      if (dialog) {
        pressKey(target, "Escape");
        if (dialog.open) dialog.close();
        return;
      }
      const open = [...document.querySelectorAll<HTMLElement>('[aria-expanded="true"]')].filter(shown);
      if (open.length) {
        pressKey(target, "Escape");
        // A menu that doesn't close on Escape closes from its own button.
        window.setTimeout(() => {
          if (open[0].getAttribute("aria-expanded") === "true") open[0].click();
        }, 50);
        return;
      }
      const details = (document.activeElement as HTMLElement | null)?.closest("details[open]");
      if (details) {
        (details as HTMLDetailsElement).open = false;
        details.querySelector<HTMLElement>("summary")?.focus();
        return;
      }
      if (history.length > 1) history.back();
      else live.current.router.push("/");
    };

    /** L and R: the tab before or after the chosen one in the page's first row of tabs. */
    const tab = (by: -1 | 1) => {
      const on = [...document.querySelectorAll<HTMLElement>('main [aria-current="page"], main [aria-pressed="true"], main [aria-selected="true"]')].filter(shown)[0];
      const row = on?.parentElement;
      if (!on || !row) return;
      const tabs = [...row.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.matches("a[href], button") && shown(c));
      const next = tabs[tabs.indexOf(on) + by];
      if (next) {
        next.click();
        focusOn(next);
      }
    };

    const search = () => {
      const box = [...document.querySelectorAll<HTMLInputElement>('main input[type="search"], main input[name="q"], input[type="search"]')].filter(shown)[0];
      if (box) {
        focusOn(box);
        activate(box);
      } else live.current.router.push("/search");
    };

    // The keyboard on the screen: the stick picks a key, A types it, B deletes, X is a space, Y shift, Start is Enter.
    const keyboard = (el: HTMLInputElement | HTMLTextAreaElement, down: Set<string>, dir: Dir | null, go: boolean) => {
      const { kbAt: at, shift: up } = live.current;
      const rows = ROWS.length + 1;
      const width = (r: number) => (r === ROWS.length ? BOTTOM.length : ROWS[r].length);
      if (go && dir) {
        let { row, col } = at;
        if (dir === "left") col = (col - 1 + width(row)) % width(row);
        if (dir === "right") col = (col + 1) % width(row);
        if (dir === "up" || dir === "down") {
          const nr = (row + (dir === "down" ? 1 : -1) + rows) % rows;
          col = Math.round((col / Math.max(1, width(row) - 1)) * (width(nr) - 1));
          row = nr;
        }
        setKbAt({ row, col });
      }
      const type = (s: string) => setValue(el, el.value + s);
      const close = (submit: boolean) => {
        endTyping(el);
        setTyping(null);
        // Enter, as a keyboard would: the page's own Enter handling first, then the form it's in.
        if (submit && pressKey(el, "Enter")) {
          const form = el.closest("form");
          if (form && !(el instanceof HTMLTextAreaElement)) form.requestSubmit();
        }
        focusOn(el);
      };
      if (down.has("a")) {
        if (at.row < ROWS.length) {
          const ch = ROWS[at.row][at.col];
          type(up ? ch.toUpperCase() : ch);
          if (up) setShift(false);
        } else {
          const k = BOTTOM[at.col].k;
          if (k === "space") type(" ");
          if (k === "back") setValue(el, el.value.slice(0, -1));
          if (k === "shift") setShift(!up);
          if (k === "done") close(false);
        }
      }
      if (down.has("b")) {
        if (el.value) setValue(el, el.value.slice(0, -1));
        else close(false);
      }
      if (down.has("x")) type(" ");
      if (down.has("y")) setShift(!up);
      if (down.has("start")) close(true);
      if (down.has("z")) close(false);
    };

    return listen("nav", (now, was, at) => {
      const down = pressed(now, was);
      const dir = direction(now);
      const r = repeatStep(dir, held.current.dir, held.current.since, held.current.last, at);
      held.current = { dir, since: r.since, last: r.last };
      const c = Math.abs(now.cy) >= DEADZONE || Math.abs(now.cx) >= DEADZONE;
      if (!down.size && !r.go && !c) return;
      document.documentElement.setAttribute("data-pad", "");
      if (!greeted.current) {
        greeted.current = true;
        if (!sessionStorage.getItem("smashy.pad.hello")) {
          sessionStorage.setItem("smashy.pad.hello", "1");
          showToast(live.current.t("ui.pad.hello"));
        }
      }
      const { help: helpOpen, typing: el } = live.current;
      if (el) {
        keyboard(el, down, dir, r.go);
        return;
      }
      if (helpOpen) {
        if (down.has("b") || down.has("start") || down.has("a")) setHelp(false);
        return;
      }
      if (r.go && dir) step(dir);
      if (down.has("a")) activate(document.activeElement as HTMLElement | null);
      if (down.has("b")) back();
      if (down.has("x")) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        (document.getElementById("main") ?? document.body).focus({ preventScroll: true });
      }
      if (down.has("y")) search();
      if (down.has("l")) tab(-1);
      if (down.has("r")) tab(1);
      if (down.has("start")) setHelp(true);
      // The C-stick scrolls whatever is around the focus, or the page; further pushed, faster.
      if (c) {
        const sy = Math.abs(now.cy) >= DEADZONE ? -Math.sign(now.cy) * now.cy * now.cy * 26 : 0;
        const sx = Math.abs(now.cx) >= DEADZONE ? Math.sign(now.cx) * now.cx * now.cx * 26 : 0;
        if (sy) (scroller(document.activeElement, true, sy) ?? window).scrollBy({ top: sy });
        if (sx) scroller(document.activeElement, false, sx)?.scrollBy({ left: sx });
      }
    });
  }, []);

  const hasPad = typeof window !== "undefined" && controllers().length > 0;
  return (
    <>
      {menu && (
        <p role="status" className="pad-menu-note">
          {t("ui.pad.menu")}
        </p>
      )}
      {help && hasPad && (
        <div className="pad-help" role="dialog" aria-modal="true" aria-label={t("ui.pad.title")}>
          <h2 className="font-display text-lg">{t("ui.pad.title")}</h2>
          <dl>
            {HELP.map(([k, what]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{t(what)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-meta text-muted">
            {t("ui.pad.more")}{" "}
            <a href="/controller" className="link" onClick={() => setHelp(false)}>
              {t("ui.pad.page")}
            </a>
          </p>
          <button type="button" className="btn btn-md btn-outline" onClick={() => setHelp(false)}>
            {t("ui.dismiss")}
          </button>
        </div>
      )}
      {typing && (
        <div className="pad-kb" aria-label={t("ui.pad.kb")}>
          <p className="text-meta text-muted">{t("ui.pad.kbHint")}</p>
          {ROWS.map((row, r) => (
            <div key={row} className="pad-kb-row">
              {[...row].map((ch, c) => (
                <button
                  key={ch}
                  type="button"
                  tabIndex={-1}
                  className={kbAt.row === r && kbAt.col === c ? "on" : undefined}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setValue(typing, typing.value + (shift ? ch.toUpperCase() : ch));
                  }}
                >
                  {shift ? ch.toUpperCase() : ch}
                </button>
              ))}
            </div>
          ))}
          <div className="pad-kb-row">
            {BOTTOM.map((k, c) => (
              <button
                key={k.k}
                type="button"
                tabIndex={-1}
                className={`${k.wide ? "wide " : ""}${kbAt.row === ROWS.length && kbAt.col === c ? "on" : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  if (k.k === "space") setValue(typing, typing.value + " ");
                  if (k.k === "back") setValue(typing, typing.value.slice(0, -1));
                  if (k.k === "shift") setShift(!shift);
                  if (k.k === "done") {
                    endTyping(typing);
                    setTyping(null);
                  }
                }}
              >
                {t(`ui.pad.key.${k.k}` as MessageKey)}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
