// A small burst of hit sparks from a thing you just did (round 1625): a like, a follow, a sign-up, a right answer.
// Smashy's one celebration, so every "yes!" feels the same. A few slanted shards fly out and are gone in under half
// a second; drawn straight on the page (no React state, nothing to clean up). Does nothing for people who ask for
// less motion.
const COLORS = ["#ffd447", "#fff0b0", "#ff6a55"];

/** Throws sparks from the middle of `from`. `big` is for the rare moments (a win, a finished sign-up). */
export function hitSpark(from: Element | null | undefined, { big = false }: { big?: boolean } = {}): void {
  if (!from || typeof window === "undefined" || typeof from.animate !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = from.getBoundingClientRect();
  if (!r.width && !r.height) return;
  const count = big ? 14 : 7;
  const reach = big ? 62 : 24;
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.style.cssText = `position:fixed;left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;width:0;height:0;z-index:90;pointer-events:none`;
  // A window opened with showModal() covers everything outside it, so sparks from inside one stay inside it.
  (from.closest("dialog[open]") ?? document.body).appendChild(box);
  let last: Animation | undefined;
  for (let i = 0; i < count; i++) {
    const angle = (360 / count) * i + Math.random() * 18;
    const far = reach * (0.75 + Math.random() * 0.5);
    const shard = document.createElement("i");
    const long = big ? 13 : 8;
    shard.style.cssText = `position:absolute;left:${-long / 2}px;top:-1.5px;width:${long}px;height:3px;background:${COLORS[i % COLORS.length]};clip-path:polygon(0 50%,35% 0,100% 50%,35% 100%)`;
    box.appendChild(shard);
    last = shard.animate(
      [
        { transform: `rotate(${angle}deg) translateX(${far * 0.25}px) scaleX(0.4)`, opacity: 1 },
        { transform: `rotate(${angle}deg) translateX(${far * 0.8}px) scaleX(1)`, opacity: 1, offset: 0.55 },
        { transform: `rotate(${angle}deg) translateX(${far}px) scaleX(0.1)`, opacity: 0 },
      ],
      { duration: big ? 480 : 340, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)", fill: "forwards" },
    );
  }
  // onfinish never comes in a hidden tab, so a timer makes sure the box goes.
  const gone = () => box.remove();
  last?.addEventListener("finish", gone);
  window.setTimeout(gone, 1200);
}
