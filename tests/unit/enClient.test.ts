// The browser's trimmed English (src/lib/i18n/en.client.ts, round 565): every phrase browser code can
// show, and nothing else, so a first visit downloads less. This test finds those phrases the way the
// browser bundle does (every "use client" file and everything it imports, plus keys that server files
// hand to <T k=…> and *Key= props) and fails when en.client.ts lacks one.
// Regenerate after adding phrases:   UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/enFull";
import { en as clientEn } from "@/lib/i18n/en.client";
import { es } from "@/lib/i18n/es";
import { ja } from "@/lib/i18n/ja";
import { fr } from "@/lib/i18n/fr";
import { es as clientEs } from "@/lib/i18n/es.client";
import { ja as clientJa } from "@/lib/i18n/ja.client";
import { fr as clientFr } from "@/lib/i18n/fr.client";

// Spanish, Japanese and French get the same trimming (round 746): a visitor reading one of them used to
// download all of it, about twice what an English visitor downloads.
const OTHERS = [
  { lang: "es", full: es as Record<string, string>, client: clientEs as Record<string, string> },
  { lang: "ja", full: ja as Record<string, string>, client: clientJa as Record<string, string> },
  { lang: "fr", full: fr as Record<string, string>, client: clientFr as Record<string, string> },
];

const SRC = "src";
const OUT = "src/lib/i18n/en.client.ts";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(normalize(p).replace(/\\/g, "/"));
  }
  return out;
}

/** The keys browser code can show. */
export function browserKeys(): Set<string> {
  const all = new Set(Object.keys(en));
  const files = new Map(walk(SRC).map((p) => [p, readFileSync(p, "utf8")]));
  const resolve = (from: string, spec: string): string | null => {
    let base: string;
    if (spec.startsWith("@/")) base = `${SRC}/${spec.slice(2)}`;
    else if (spec.startsWith(".")) base = normalize(join(dirname(from), spec)).replace(/\\/g, "/");
    else return null;
    for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base]) if (files.has(c)) return c;
    return null;
  };
  // Every file the browser bundle can include: "use client" files and what they import (not type-only).
  const seen = new Set<string>();
  // …and server files that hand <T> a key they work out (`<T k={cardKey(c)} />`, `<T k={w.text} />`):
  // the key is written somewhere in that file or in what it imports, so those are read the same way.
  // (The "What is Smashy?" page lacked 25 phrases this way: it failed to start cleanly in the browser
  // and fetched all of English to recover.)
  const stack = [...files].filter(([, s]) => /^\s*["']use client["']/.test(s) || /<T\s+k=\{(?!["'`])/.test(s)).map(([p]) => p);
  while (stack.length) {
    const p = stack.pop()!;
    if (seen.has(p)) continue;
    seen.add(p);
    if (p.includes("/i18n/")) continue;
    for (const m of files.get(p)!.matchAll(/(?:import|export)\s(?!type\s)[^;]*?from\s+["']([^"']+)["']|import\(["']([^"']+)["']\)/g)) {
      const r = resolve(p, m[1] ?? m[2]);
      if (r) stack.push(r);
    }
  }
  const need = new Set<string>();
  const prefixes = new Set<string>();
  for (const p of seen) {
    const s = files.get(p)!;
    for (const m of s.matchAll(/["'`]([a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z0-9_.]+)["'`]/g)) if (all.has(m[1])) need.add(m[1]);
    for (const m of s.matchAll(/`([a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z0-9_.]*)\$\{/g)) prefixes.add(m[1]);
  }
  // Server files handing keys to browser components: <T k="…">, labelKey="…", and `k={`prefix.${x}`}`.
  for (const s of files.values()) {
    for (const m of s.matchAll(/\b(?:k|label|[a-zA-Z]*Key)=["']([^"']+)["']/g)) if (all.has(m[1])) need.add(m[1]);
    for (const m of s.matchAll(/\b(?:k|label|[a-zA-Z]*Key)=\{`([^`$]*)\$\{/g)) prefixes.add(m[1]);
  }
  for (const pre of prefixes) if (pre.includes(".")) for (const k of all) if (k.startsWith(pre)) need.add(k);
  return need;
}

// English by area (round 1419, Matthew: "the feed is noticeably slow for a first time load"): all of the
// browser's English was 257 KB on every first visit, three quarters of it phrases only one part of the site shows
// (the host tools, the Arcade, Practice…). A phrase that only one top-level folder of src/app reaches goes in
// that area's file (src/lib/i18n/areas/<folder>.tsx), which the folder's layout wraps its pages in, so it comes
// with that part's pages; the rest (anything the root layout, the Feed or two areas reach) stays in en.client.ts.
// An area smaller than MIN_AREA bytes stays in en.client.ts too (not worth a layout).
const AREAS_DIR = "src/lib/i18n/areas";
const MIN_AREA = 2000;
const CORE_SEEDS = ["src/app/layout.tsx", "src/app/page.tsx", "src/app/not-found.tsx", "src/app/error.tsx", "src/app/global-error.tsx"];
const GENERATED = "// GENERATED by tests/unit/enClient.test.ts";

/** Which of `need` each area gets (the rest stay in en.client.ts). */
export function englishAreas(need: Set<string>): Map<string, string[]> {
  const all = new Set(Object.keys(en));
  const files = new Map(walk(SRC).map((p) => [p, readFileSync(p, "utf8")]));
  const resolve = (from: string, spec: string): string | null => {
    let base: string;
    if (spec.startsWith("@/")) base = `${SRC}/${spec.slice(2)}`;
    else if (spec.startsWith(".")) base = normalize(join(dirname(from), spec)).replace(/\\/g, "/");
    else return null;
    for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base]) if (files.has(c)) return c;
    return null;
  };
  // Every file a page can bring along, server or browser (a server file can hand a key to a browser one).
  const reach = (seeds: string[]) => {
    const seen = new Set<string>();
    const stack = seeds.filter((f) => files.has(f));
    while (stack.length) {
      const p = stack.pop()!;
      if (seen.has(p)) continue;
      seen.add(p);
      if (p.includes("/i18n/")) continue;
      for (const m of files.get(p)!.matchAll(/(?:import|export)\s(?!type\s)[^;]*?from\s+["']([^"']+)["']|import\(["']([^"']+)["']\)/g)) {
        const r = resolve(p, m[1] ?? m[2]);
        if (r) stack.push(r);
      }
    }
    return seen;
  };
  const keysIn = (s: string, into: Set<string>) => {
    const pre: string[] = [];
    for (const m of s.matchAll(/["'`]([a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z0-9_.]+)["'`]/g)) if (all.has(m[1])) into.add(m[1]);
    for (const m of s.matchAll(/`([a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z0-9_.]*)\$\{/g)) pre.push(m[1]);
    for (const p of pre) if (p.includes(".")) for (const k of all) if (k.startsWith(p)) into.add(k);
  };
  const core = new Set<string>();
  for (const f of reach(CORE_SEEDS)) keysIn(files.get(f)!, core);
  const users = new Map<string, Set<string>>();
  // Not api: it shows no page, so what it says (the Discord bot's answers, round 1690) never needs a browser's copy.
  for (const dir of readdirSync(`${SRC}/app`).filter((n) => n !== "api" && statSync(`${SRC}/app/${n}`).isDirectory())) {
    const keys = new Set<string>();
    for (const f of reach([...files.keys()].filter((f) => f.startsWith(`${SRC}/app/${dir}/`)))) keysIn(files.get(f)!, keys);
    for (const k of keys) (users.get(k) ?? users.set(k, new Set()).get(k)!).add(dir);
  }
  const byArea = new Map<string, string[]>();
  for (const k of Object.keys(en)) {
    if (!need.has(k) || core.has(k)) continue;
    const u = users.get(k);
    if (u?.size !== 1) continue;
    const area = [...u][0];
    (byArea.get(area) ?? byArea.set(area, []).get(area)!).push(k);
  }
  const size = (keys: string[]) => keys.reduce((n, k) => n + k.length + String((en as Record<string, string>)[k]).length, 0);
  for (const [area, keys] of byArea) if (size(keys) < MIN_AREA) byArea.delete(area);
  return new Map([...byArea].sort((a, b) => a[0].localeCompare(b[0])));
}

const areaFile = (area: string, keys: string[]) => `"use client";
${GENERATED}: do not edit. The English only /${area} shows (round 1419); src/app/${area}/layout.tsx wraps
// its pages in this, so these phrases come with that part's pages. Regenerate with
//   UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts
import type { ReactNode } from "react";
import { addEnglish } from "../base";

addEnglish({
${keys.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify((en as Record<string, string>)[k])},`).join("\n")}
});

export default function EnglishArea({ children }: { children: ReactNode }) {
  return children;
}
`;

const layoutFile = (area: string) => `${GENERATED} (round 1419): the English only /${area} shows comes with its pages.
// Replace it with a layout of your own if you like, as long as it wraps the pages in <EnglishArea>.
import type { ReactNode } from "react";
import EnglishArea from "@/lib/i18n/areas/${area}";

export default function Layout({ children }: { children: ReactNode }) {
  return <EnglishArea>{children}</EnglishArea>;
}
`;

describe("the browser's trimmed English", () => {
  const need = browserKeys();
  const areas = englishAreas(need);
  const inArea = new Set([...areas.values()].flat());

  if (process.env.UPDATE_EN_CLIENT) {
    it("writes en.client.ts", () => {
      const keys = Object.keys(en).filter((k) => need.has(k));
      const coreKeys = keys.filter((k) => !inArea.has(k));
      const body = coreKeys.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify((en as Record<string, string>)[k])},`).join("\n");
      writeFileSync(
        OUT,
        `// GENERATED by tests/unit/enClient.test.ts: do not edit. The English phrases browser code shows
// (round 565); next.config.ts gives browser builds this file in place of en.ts. Regenerate with
//   UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts
import type { en as full } from "./en";
export type { MessageKey } from "./en";

export const en = {
${body}
} as unknown as typeof full;
`,
      );
      expect(existsSync(OUT)).toBe(true);
      mkdirSync(AREAS_DIR, { recursive: true });
      for (const f of readdirSync(AREAS_DIR)) if (!areas.has(f.replace(/\.tsx$/, ""))) rmSync(`${AREAS_DIR}/${f}`);
      for (const [area, list] of areas) writeFileSync(`${AREAS_DIR}/${area}.tsx`, areaFile(area, list));
      for (const dir of readdirSync(`${SRC}/app`)) {
        const layout = `${SRC}/app/${dir}/layout.tsx`;
        const mine = existsSync(layout) && readFileSync(layout, "utf8").startsWith(GENERATED);
        if (areas.has(dir) && !existsSync(layout)) writeFileSync(layout, layoutFile(dir));
        else if (!areas.has(dir) && mine) rmSync(layout);
      }
      for (const { lang, full } of OTHERS) {
        const lines = keys.filter((k) => k in full).map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(full[k])},`).join("\n");
        writeFileSync(
          `src/lib/i18n/${lang}.client.ts`,
          `// GENERATED by tests/unit/enClient.test.ts: do not edit. The phrases browser code shows, in this
// language (round 746); next.config.ts gives browser builds this file in place of ${lang}.ts. Regenerate with
//   UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts
import type { MessageKey } from "./en";

export const ${lang} = {
${lines}
} as unknown as Record<MessageKey, string>;
`,
        );
      }
    });
    return;
  }

  it("has the same phrases, word for word, in Spanish, Japanese and French", () => {
    for (const { lang, full, client } of OTHERS) {
      const missing = [...need].filter((k) => k in full && !(k in client));
      const changed = Object.entries(client).filter(([k, v]) => full[k] !== v).map(([k]) => k);
      expect({ lang, missing, changed }, "run: UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts").toEqual({ lang, missing: [], changed: [] });
    }
  });

  it("has every phrase browser code can show", () => {
    const missing = [...need].filter((k) => !(k in clientEn) && !inArea.has(k));
    expect(missing, "run: UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts").toEqual([]);
  });

  it("has each area's English in its file, and each area's layout wraps its pages in it (round 1419)", () => {
    for (const [area, list] of areas) {
      const file = `${AREAS_DIR}/${area}.tsx`;
      expect(existsSync(file) && readFileSync(file, "utf8") === areaFile(area, list), `${file}: run UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts`).toBe(true);
      const layout = `${SRC}/app/${area}/layout.tsx`;
      expect(existsSync(layout) && /<EnglishArea>/.test(readFileSync(layout, "utf8")) && readFileSync(layout, "utf8").includes(`@/lib/i18n/areas/${area}`), `${layout} must wrap the pages in <EnglishArea> from @/lib/i18n/areas/${area}`).toBe(true);
    }
    for (const f of existsSync(AREAS_DIR) ? readdirSync(AREAS_DIR) : []) expect(areas.has(f.replace(/\.tsx$/, "")), `${AREAS_DIR}/${f} is no longer an area: run UPDATE_EN_CLIENT=1`).toBe(true);
    for (const k of inArea) expect(k in clientEn, `${k} is in an area file and in en.client.ts`).toBe(false);
  });

  it("matches the full English word for word", () => {
    const changed = Object.entries(clientEn).filter(([k, v]) => (en as Record<string, string>)[k] !== v).map(([k]) => k);
    expect(changed, "run: UPDATE_EN_CLIENT=1 npx vitest run tests/unit/enClient.test.ts").toEqual([]);
  });

  it("is smaller than the full English", () => {
    expect(Object.keys(clientEn).length).toBeLessThan(Object.keys(en).length * 0.8);
  });
});
