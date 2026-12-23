// What a guide video teaches, part by part, summed up by Smashy from the creator's own captions (round 1205).
// Each part names its chapter and links to its moment; a line credits the video. Closed by default.
import NewTab from "@/components/ui/NewTab";
import { clockTime, youtubeAt } from "@/lib/essentials";

export default function GuideNotes({ id, notes, label, credit }: { id: string; notes: { at: number; chapter: string; text: string }[]; label: string; credit: string }) {
  if (!notes.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-0.5 font-semibold text-brand">{label}</summary>
      <p className="mt-2 text-meta text-muted">{credit}</p>
      <ol className="mt-2 flex flex-col gap-3">
        {notes.map((n) => (
          <li key={n.at} className="flex flex-col gap-0.5">
            <a href={youtubeAt(id, n.at)} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
              <span className="tabular-nums text-muted">{clockTime(n.at)}</span> {n.chapter}
              <NewTab />
            </a>
            <p className="break-words">{n.text}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
