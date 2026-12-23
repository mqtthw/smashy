// Every chapter of a guide video (round 1203 for Third Chair's Melee guides, 1204 for Ultimate's guide channels),
// each linking to its moment in the video: what the video covers is on the page by name and found by search, instead
// of only inside the video. Closed by default; opens on a click.
import NewTab from "@/components/ui/NewTab";
import { clockTime, youtubeAt } from "@/lib/essentials";

export default function GuideChapters({ video, label }: { video: { id: string; items: [number, string][] }; label: string }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-0.5 font-semibold text-brand">{label} ({video.items.length})</summary>
      <ol className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {video.items.map(([at, name]) => (
          <li key={`${at}-${name}`}>
            <a href={youtubeAt(video.id, at)} target="_blank" rel="noopener noreferrer" className="flex gap-2 py-0.5 hover:underline">
              <span className="w-12 shrink-0 text-right tabular-nums text-muted">{clockTime(at)}</span>
              <span className="min-w-0 break-words">{name}</span>
              <NewTab />
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
