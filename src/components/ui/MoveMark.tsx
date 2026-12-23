// Places moved in a ranking: a green triangle up or a red one down, with how many. Nothing for no move.
// Safe on the server.
import Icon from "./Icon";

export default function MoveMark({ by, title, className = "" }: { by: number | null; title?: string; className?: string }) {
  if (!by) return null;
  return (
    <span className={`move-mark ${by > 0 ? "text-success" : "text-danger"} ${className}`} title={title}>
      <Icon name={by > 0 ? "triangleUp" : "triangleDown"} />
      {Math.abs(by)}
    </span>
  );
}
