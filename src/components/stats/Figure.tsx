// "22 wins" with the number standing out: the phrase is one translated string, so the number is found inside it and the
// words around it (before or after, whichever the language puts them) stay small. `n`: the number itself, for phrases
// with another number in them ("top 8"). A phrase that says it in words ("once") shows as it is. Styles: look/stats.css.
export default function Figure({ text, n, className = "" }: { text: string; n: number; className?: string }) {
  const num = String(n);
  // Last one in languages that say "top 8 placings: 8"; the first everywhere else.
  const at = text.startsWith("トップ") ? text.lastIndexOf(num) : text.indexOf(num);
  if (at < 0) return <span className={`fig ${className}`}>{text}</span>;
  return (
    <span className={`fig ${className}`}>
      {text.slice(0, at)}
      <b>{num}</b>
      {text.slice(at + num.length)}
    </span>
  );
}
