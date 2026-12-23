// Symbols in share pictures (round 1180): ★ ☆ ≤ come from the bundled symbol fonts, not from Google Fonts
// (which answered 400 for them, leaving an empty box and a "Failed to load dynamic font" error).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderOg } from "@/lib/ogCard";

afterEach(() => vi.restoreAllMocks());

describe("renderOg symbols", () => {
  it("draws ★ ☆ ≤ ✓ ▲ without asking the network for a font", async () => {
    const realFetch = globalThis.fetch;
    const network: string[] = [];
    // next/og loads its own drawing code from a data: URL; anything over the network is a font download.
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("data:")) return realFetch(input, init);
      network.push(url);
      return Promise.reject(new Error("no network in this test"));
    });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await renderOg({ label: "Top 8", section: "events", children: createElement("div", { style: { display: "flex" } }, "★ Mango ☆ ≤ ✓ ▲") });
    const png = Buffer.from(await res.arrayBuffer());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(network).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  }, 30_000);
});
