/** The red "LIVE" plate with a blinking light (look/icons.css). `children` replaces the word ("Game 2", "3 live"). */
export default function LiveDot({ children }: { children?: React.ReactNode }) {
  return (
    <span className="live-mark">
      <span aria-hidden="true" className="live-light" />
      {children ?? "LIVE"}
    </span>
  );
}
