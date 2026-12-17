// Page words: how much each main page says (docs/ui-ux-overhaul-plan.md, "fewer words"). Run the app
// first (npm run dev), then:
//
//   npm run words                         # the main pages on http://localhost:3000
//   npm run words -- https://smashy.gg    # the live site
//   npm run words -- --only /events /new  # just these pages
//   (In Git Bash, which rewrites arguments starting with "/", run it from PowerShell instead.)
//
// It prints a table to paste into a SPEC entry: run it before and after a round that cuts a page down.
//
// What it counts, as a signed-out guest, in the page's own part (the side menu and the phone tab bar
// are left out):
//   words     every word a visitor can read, button and link labels included
//   long      blocks of text of 14 words or more: the sentences and paragraphs a page asks you to read
//   links     links you could click
//   buttons   buttons
//   headings  titles and section headings
//
// What it can't see: it reads the page as the server sends it, not in a browser. Parts that only load in
// the browser after the page opens (a few lists and feeds) are not counted, and it can't measure how many
// screens tall a page is. Text for screen readers only ("opens in a new tab") is left out.
const args = process.argv.slice(2);
const onlyAt = args.indexOf("--only");
const only = onlyAt >= 0 ? args.slice(onlyAt + 1) : null;
const base = (args.find((a, i) => !a.startsWith("--") && (onlyAt < 0 || i < onlyAt)) ?? process.env.SMASHY_URL ?? "http://localhost:3000").replace(/\/$/, "");

const PAGES = [
  "/", "/new", "/games", "/games/melee", "/games/melee/fox", "/glossary",
  "/events", "/play", "/ladder", "/arcade", "/practice",
  "/history", "/history/timeline", "/history/records", "/history/characters", "/rankings",
  "/discuss", "/reels", "/search", "/brackets", "/leagues", "/seasons", "/scenes",
  "/host/about", "/host/guide", "/help", "/about", "/profile",
];
// One real example of each kind of page that needs an id: the first such link found on a page that lists them.
const EXAMPLES = [
  { from: "/events", link: /href="(\/events\/[a-z0-9][^"/?#]+)"/ },
  { from: "/history", link: /href="(\/history\/major\/[^"?#]+)"/ },
  { from: "/history/records", link: /href="(\/players\/[^"/?#]+)"/ },
];

const LONG = 14;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Removes every <tag …>…</tag> block, nested ones of the same tag included. */
function dropTag(html, tag) {
  const open = new RegExp(`<${tag}\\b`, "gi");
  const any = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  let out = "";
  let pos = 0;
  for (;;) {
    open.lastIndex = pos;
    const start = open.exec(html);
    if (!start) return out + html.slice(pos);
    out += html.slice(pos, start.index);
    any.lastIndex = start.index;
    let depth = 0;
    let end = html.length;
    for (let m; (m = any.exec(html)); ) {
      if (m[0].endsWith("/>")) continue;
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        end = any.lastIndex;
        break;
      }
    }
    pos = end;
  }
}

export function measure(html) {
  let h = html.replace(/<!--[\s\S]*?-->/g, "");
  h = h.replace(/^[\s\S]*?<body\b[^>]*>/i, "");
  for (const tag of ["script", "style", "template", "svg", "noscript", "nav", "select"]) h = dropTag(h, tag);
  // Screen-reader-only text: small leaf elements, so one pass over un-nested ones is enough.
  h = h.replace(/<(span|p|h[1-6]|div|label)\b[^>]*class="[^"]*\bsr-only\b[^"]*"[^>]*>[^<]*<\/\1>/gi, "");
  const links = (h.match(/<a\b[^>]*\bhref=/gi) ?? []).length;
  const buttons = (h.match(/<button\b/gi) ?? []).length;
  const headings = (h.match(/<h[1-3]\b/gi) ?? []).length;
  const blocks = h
    .replace(/<\/?(p|div|li|ul|ol|dl|dt|dd|h[1-6]|section|header|footer|article|main|aside|table|tr|td|th|summary|details|br|form|label|button|figure|figcaption|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n] ?? m)
    .split("\n")
    .map((b) => b.trim().split(/\s+/).filter(Boolean))
    .filter((w) => w.length > 0);
  return {
    words: blocks.reduce((n, w) => n + w.length, 0),
    long: blocks.filter((w) => w.length >= LONG).length,
    links,
    buttons,
    headings,
  };
}

async function get(path) {
  const res = await fetch(base + path, { redirect: "follow", headers: { "User-Agent": "smashy-page-words" } });
  return { status: res.status, html: await res.text() };
}

async function main() {
  const pages = only ?? [...PAGES];
  const cache = new Map();
  const load = async (p) => {
    if (!cache.has(p)) cache.set(p, await get(p).catch((e) => ({ status: 0, html: "", error: String(e) })));
    return cache.get(p);
  };
  if (!only) {
    for (const ex of EXAMPLES) {
      const found = ex.link.exec((await load(ex.from)).html)?.[1];
      if (found) pages.push(found);
    }
  }
  console.log(`Page words on ${base} (${new Date().toISOString().slice(0, 10)}, signed out)\n`);
  console.log("| Page | Words | Long blocks | Links | Buttons | Headings |");
  console.log("|---|---:|---:|---:|---:|---:|");
  const total = { words: 0, long: 0, links: 0, buttons: 0, headings: 0 };
  for (const p of pages) {
    const { status, html } = await load(p);
    if (status !== 200) {
      console.log(`| \`${p}\` | (answered ${status || "nothing"}) | | | | |`);
      continue;
    }
    const m = measure(html);
    for (const k of Object.keys(total)) total[k] += m[k];
    console.log(`| \`${p}\` | ${m.words} | ${m.long} | ${m.links} | ${m.buttons} | ${m.headings} |`);
  }
  console.log(`| **All** | **${total.words}** | **${total.long}** | **${total.links}** | **${total.buttons}** | **${total.headings}** |`);
}

// Run as a script, not when a test imports measure().
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) await main();
