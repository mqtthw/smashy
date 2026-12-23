// Files and folders dropped on a page (round 1625). A dropped folder isn't in the browser's plain file list, so its
// replays are looked up inside it, as deep as the folder button goes.
type Entry = { isFile: boolean; isDirectory: boolean; name: string; file?: (ok: (f: File) => void, no: () => void) => void; createReader?: () => { readEntries: (ok: (e: Entry[]) => void, no: () => void) => void } };

/** Every .slp file in what was dropped. Loose files of other kinds are kept too, so the page can say what they are. */
export async function filesFromDrop(entries: (Entry | null)[], plain: File[], max = 20000): Promise<File[]> {
  if (!entries.some((e) => e?.isDirectory)) return plain;
  const out: File[] = [];
  const walk = async (e: Entry, depth: number): Promise<void> => {
    if (out.length >= max) return;
    if (e.isFile) {
      if (!e.name.toLowerCase().endsWith(".slp")) return;
      const f = await new Promise<File | null>((ok) => e.file!(ok, () => ok(null)));
      if (f) out.push(f);
    } else if (e.isDirectory && depth <= 4) {
      const reader = e.createReader!();
      // Folders are handed over about a hundred files at a time, until an empty lot.
      for (;;) {
        const some = await new Promise<Entry[]>((ok) => reader.readEntries(ok, () => ok([])));
        if (!some.length) break;
        for (const x of some) await walk(x, depth + 1);
      }
    }
  };
  for (const e of entries) if (e) await walk(e, 0);
  return out;
}

/** What was dropped, read at once: the browser clears it as soon as the drop is over. */
export function dropped(dt: DataTransfer): Promise<File[]> {
  const entries = [...dt.items].map((i) => (i.kind === "file" ? ((i as { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry?.() ?? null) : null) as Entry | null);
  return filesFromDrop(entries, [...dt.files]);
}
