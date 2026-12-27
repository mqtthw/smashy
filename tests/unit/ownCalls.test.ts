// Round 1662: Vercel's firewall stops any call that doesn't look like a browser unless its address is let through, and
// that includes the site's own server calling itself (the history fill's start got a 429 every day for three weeks).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CHAIN_WAITS_UNTIL, FILL_PATH, chainWaits } from "@/lib/historyFillChain";
import { refusal } from "@/lib/historyFillStart";

/** The firewall's rule "Let Discord, the public API and the cron through". */
const LET_THROUGH = /^\/api\/(discord|v1|cron)(\/|$)/;

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

describe("the site's own calls to itself", () => {
  it("starts the history fill at an address the firewall lets through, where its route is", () => {
    expect(FILL_PATH).toMatch(LET_THROUGH);
    expect(readFileSync(`src/app${FILL_PATH}/route.ts`, "utf8")).toContain("export async function GET");
  });

  it("no server code fetches another of the site's /api addresses", () => {
    const bad: string[] = [];
    for (const file of files("src")) {
      const text = readFileSync(file, "utf8");
      if (!/\bfetch\(/.test(text) || !text.includes("siteUrl()")) continue;
      for (const m of text.matchAll(/new URL\(\s*[`"'](\/api\/[^`"'?$]*)/g)) if (!LET_THROUGH.test(m[1])) bad.push(`${file}: ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });
});

describe("why a run wasn't started", () => {
  const res = (status: number, headers: Record<string, string> = {}) => ({ status, headers: new Headers(headers) });
  it("names Vercel's firewall when it answered", () => {
    expect(refusal(res(429, { "x-vercel-mitigated": "challenge" }))).toBe("429, stopped by Vercel's firewall (challenge)");
    expect(refusal(res(504, { "x-vercel-error": "FUNCTION_INVOCATION_TIMEOUT" }))).toBe("504, Vercel says FUNCTION_INVOCATION_TIMEOUT");
    expect(refusal(res(401))).toBe("401");
  });
});

describe("the chain's wait for the database plan's new month", () => {
  it("ends by itself on 8 January 2027", () => {
    expect(chainWaits(Date.UTC(2026, 11, 26, 11))).toBe(true);
    expect(chainWaits(CHAIN_WAITS_UNTIL)).toBe(false);
    expect(chainWaits(Date.UTC(2027, 0, 8, 11))).toBe(false);
  });
});
