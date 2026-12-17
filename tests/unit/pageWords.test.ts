// scripts/page-words.mjs (round 1308): the count of what a page says, used before and after each
// "fewer words" round. The numbers are only worth comparing if the counting stays the same.
import { describe, expect, it } from "vitest";
import { measure } from "../../scripts/page-words.mjs";

const page = (body: string) => `<!doctype html><html><head><title>Not counted</title></head><body>${body}</body></html>`;

describe("page words", () => {
  it("counts words, links, buttons and headings in the page's own part", () => {
    const m = measure(page(`<nav><a href="/">Feed</a><a href="/events">Events</a></nav><main><h1>Events</h1><p>Find a local &amp; go.</p><a href="/x">All events</a><button>Filters</button></main>`));
    expect(m).toEqual({ words: 9, long: 0, links: 1, buttons: 1, headings: 1 });
  });

  it("leaves out scripts, loading placeholders, icons and screen-reader-only text", () => {
    const m = measure(page(`<main><script>var words = "one two three";</script><template id="B:0"><p>hidden words here</p></template><svg><title>icon name</title></svg><a href="https://example.com">Guide<span class="sr-only">(opens in a new tab)</span></a></main>`));
    expect(m.words).toBe(1);
  });

  it("counts a block of 14 words or more as long, and parts streamed in after the page shell", () => {
    const long = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen";
    const m = measure(page(`<main><p>Short line.</p></main><div hidden id="S:0"><p>${long}</p><p>${long} fifteen</p></div>`));
    expect(m.long).toBe(2);
    expect(m.words).toBe(2 + 14 + 15);
  });

  it("copes with a menu inside a menu", () => {
    expect(measure(page(`<nav>Outer <nav>inner</nav> still menu</nav><main><p>Kept.</p></main>`)).words).toBe(1);
  });
});
