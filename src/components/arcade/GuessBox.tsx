"use client";
// The guess box of the two daily puzzles (round 1625; each had its own copy): type a name, pick it from the list by
// tap, arrows or Enter, or give up. The box keeps the focus after a guess on a computer, so the next one can be typed
// at once; on a phone the keyboard closes so the guess's hints show.
import { useId, useState } from "react";
import { KeyNum, useLift } from "@/components/arcade/ArcadeBits";
import { matchOptions } from "@/lib/arcade";
import { useT } from "@/lib/i18n/client";

export default function GuessBox({ options, used, left, showLeft = false, placeholder, none, maxLength, onGuess, onGiveUp }: { options: { slug: string; name: string }[]; used: readonly string[]; left: number; /** The tries left as a line over the box (read out either way). */ showLeft?: boolean; placeholder: string; none: string; maxLength: number; onGuess: (slug: string) => void; onGiveUp: () => void }) {
  const t = useT();
  const id = useId();
  const [typed, setTyped] = useState("");
  const [on, setOn] = useState(0); // the suggestion Enter takes
  const [sure, setSure] = useState(false);
  const lift = useLift();
  const matches = matchOptions(options, typed, used);
  const at = Math.min(on, Math.max(0, matches.length - 1));
  const type = (text: string) => {
    setTyped(text);
    setOn(0);
  };
  const guess = (slug: string) => {
    type("");
    if (window.matchMedia("(pointer: coarse)").matches) document.getElementById(`${id}-box`)?.blur();
    onGuess(slug);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <p id={`${id}-left`} className={showLeft ? "text-meta text-muted" : "sr-only"}>{t("history.arcade.major.triesLeft", { n: left })}</p>
        <input
          id={`${id}-box`}
          // A search box: Safari offers "AutoFill Contact" over the keyboard on a text box that asks for a name
          // (round 1026), and never on a search box. Keyboard and Go key stay the same.
          type="search"
          role="combobox"
          aria-label={placeholder}
          aria-describedby={`${id}-left`}
          aria-autocomplete="list"
          aria-expanded={matches.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={matches.length ? `${id}-${at}` : undefined}
          value={typed}
          onChange={(e) => type(e.target.value)}
          onFocus={lift.onFocus}
          onBlur={lift.onBlur}
          onInput={lift.onInput}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return; // Enter that finishes a Japanese word isn't a guess
            if (e.key === "Escape" && typed) {
              e.preventDefault();
              type("");
            }
            if (!matches.length) return;
            // The keyboard's Go guesses the marked suggestion, the top one unless moved (round 981).
            if (e.key === "Enter") {
              e.preventDefault();
              guess(matches[at].slug);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOn((at + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
            }
          }}
          enterKeyHint="go"
          maxLength={maxLength}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={placeholder}
          className="field arcade-reveal text-base"
        />
      </div>
      <ul id={`${id}-list`} role="listbox" aria-label={placeholder} hidden={!matches.length} className={matches.length ? "arcade-pop card flex flex-col divide-y divide-line overflow-hidden" : undefined}>
        {matches.map((o, i) => (
          <li
            key={o.slug}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === at}
            onMouseDown={(e) => e.preventDefault()} // the box keeps the focus
            onClick={() => guess(o.slug)}
            className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-3 text-base sm:py-2 sm:text-sm ${i === at ? "bg-(--select) text-(--on-select)" : "hover:bg-(--plane-3)"}`}
          >
            {o.name}
            {i === at && <KeyNum n="↵" />}
          </li>
        ))}
      </ul>
      {typed.trim() !== "" && !matches.length && <p className="text-sm text-muted" role="status">{none}</p>}
      <button type="button" onClick={() => (sure ? onGiveUp() : setSure(true))} onBlur={() => setSure(false)} className={`tap-over self-start py-2 text-sm font-semibold ${sure ? "text-danger" : "text-muted"} hover:underline`}>
        {t(sure ? "history.arcade.giveUp.sure" : "history.arcade.giveUp")}
      </button>
      {lift.room}
    </div>
  );
}
