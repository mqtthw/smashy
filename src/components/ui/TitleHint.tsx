// A page's title with its "?" (and a game badge, if there is one). They flow like words after the title, so when the
// title wraps they stay beside its last word instead of drifting to the far edge or dropping to a line alone.
import type { ReactNode } from "react";
import Hint from "./Hint";

export default function TitleHint({ title, badge, hint }: { title: ReactNode; badge?: ReactNode; hint?: ReactNode }) {
  return (
    <div className={`min-w-0 max-w-full ${hint ? "pr-8" : ""}`}>
      <h1 className="inline text-2xl font-bold">{title}</h1>
      {badge && <span className="title-mark ml-2">{badge}</span>}
      {/* The "?" takes no width of its own: the padding keeps its room. */}
      {hint && <span className="title-mark w-0 whitespace-nowrap"><span className="ml-2 whitespace-normal"><Hint>{hint}</Hint></span></span>}
    </div>
  );
}
