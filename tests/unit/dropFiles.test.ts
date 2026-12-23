import { describe, expect, it } from "vitest";
import { filesFromDrop } from "@/components/slippi/dropFiles";

const file = (name: string) => ({ isFile: true, isDirectory: false, name, file: (ok: (f: File) => void) => ok(new File(["x"], name)) });
const folder = (name: string, inside: unknown[], lot = 2) => ({
  isFile: false,
  isDirectory: true,
  name,
  createReader: () => {
    let at = 0;
    return { readEntries: (ok: (e: never[]) => void) => ok(inside.slice(at, (at += lot)) as never[]) };
  },
});

describe("files dropped on the replay page", () => {
  it("uses the plain list when no folder was dropped", async () => {
    const plain = [new File(["x"], "Game_1.slp"), new File(["x"], "notes.txt")];
    expect(await filesFromDrop([file("Game_1.slp"), file("notes.txt")], plain)).toEqual(plain);
  });
  it("finds every replay in a folder and the folders inside it, however many lots they come in", async () => {
    const got = await filesFromDrop([folder("Slippi", [file("a.slp"), file("b.SLP"), file("c.txt"), folder("2026-12", [file("d.slp")]), file("e.slp")])], []);
    expect(got.map((f) => f.name)).toEqual(["a.slp", "b.SLP", "d.slp", "e.slp"]);
  });
  it("stops at the limit", async () => {
    expect(await filesFromDrop([folder("Slippi", [file("a.slp"), file("b.slp"), file("c.slp")])], [], 2)).toHaveLength(2);
  });
});
