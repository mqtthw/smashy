// Reads the frame data files on the server (round 1689): one character at a time, so a page loads only what it shows.
import type { FrameMove, FramePictures, FrameStats } from "./frameData";
import { moveSlug } from "./frameData";
import { CHARACTERS } from "./characters";
import stats from "./frameData/stats.json";

export const FRAME_STATS = stats as Record<string, FrameStats>;
export const hasFrameData = (who: string) => who in FRAME_STATS && CHARACTERS.melee.some((c) => c.key === who);

export async function frameMoves(who: string): Promise<FrameMove[]> {
  return (await import(`./frameData/${who}.json`)).default as FrameMove[];
}
export async function framePictures(who: string): Promise<FramePictures> {
  return (await import(`./frameData/pictures/${who}.json`)).default as FramePictures;
}
export const findMove = (moves: FrameMove[], slug: string) => moves.find((m) => moveSlug(m.k) === slug) ?? null;

const FOLDER = "/outlines/melee/framedata";
/** The address of a move's moving picture (one that looks just like another's is that one's). */
export function pictureUrl(who: string, pictures: FramePictures, key: string): string | null {
  const p = pictures.p[key];
  if (!p) return null;
  const at = p.startsWith("=") ? p.slice(1) : key;
  return `${FOLDER}/${who}/${at}.json?h=${pictures.p[at]}`;
}
export const cardSheetUrl = (who: string, pictures: FramePictures) => `${FOLDER}/${who}/${pictures.sheet}`;
