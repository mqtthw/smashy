import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("node:fs/promises", () => ({ readFile: vi.fn(async () => Buffer.from("file")) }));

// What Smashy asks Bluesky for when a post has a video or a link (round 1635). No real requests are made.
const blob = { $type: "blob", ref: { $link: "b1" }, mimeType: "video/mp4", size: 4 };
const video = { slug: "parry", shows: "The parry trainer.", width: 1080, height: 1920 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let asked: { url: string; init?: RequestInit }[] = [];

function bluesky(answers: Record<string, () => Response>) {
  asked = [];
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    asked.push({ url: String(url), init });
    const hit = Object.entries({
      "server.createSession": () => json({ accessJwt: "t", did: "did:plc:me", didDoc: { service: [{ id: "#atproto_pds", serviceEndpoint: "https://pds.example" }] } }),
      "server.getServiceAuth": () => json({ token: "v" }),
      "repo.uploadBlob": () => json({ blob }),
      "repo.createRecord": () => json({ uri: "at://did:plc:me/app.bsky.feed.post/r1" }),
      ...answers,
    }).find(([k]) => new URL(url).pathname.endsWith(k));
    if (!hit) throw new Error(`unexpected ${url}`);
    return hit[1]();
  });
}
const record = () => JSON.parse(String(asked.find((a) => a.url.endsWith("createRecord"))?.init?.body)).record;
const went = (part: string) => asked.filter((a) => a.url.includes(part)).length;

describe("posting on Bluesky with media", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("BLUESKY_APP_PASSWORD", "test");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });
  const post = async (text: string, v?: typeof video) => (await import("@/lib/personaBluesky")).postToBluesky(text, v);

  it("waits for the video service, then posts with the video", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
    let polls = 0;
    bluesky({
      "video.uploadVideo": () => json({ jobId: "j", state: "JOB_STATE_ENCODING" }),
      "video.getJobStatus": () => json({ jobStatus: ++polls < 2 ? { jobId: "j", state: "JOB_STATE_ENCODING" } : { jobId: "j", state: "JOB_STATE_COMPLETED", blob } }),
    });
    expect(await post("Can you parry this?", video)).toContain("/post/r1");
    expect(record().embed).toEqual({ $type: "app.bsky.embed.video", video: blob, alt: "The parry trainer.", aspectRatio: { width: 1080, height: 1920 } });
    expect(asked.find((a) => a.url.includes("getServiceAuth"))?.url).toContain("aud=did%3Aweb%3Apds.example");
    expect(went("uploadBlob?") + asked.filter((a) => a.url.endsWith("uploadBlob")).length).toBe(0);
  });
  it("uses a video Bluesky already has, though it answers with an error", async () => {
    bluesky({ "video.uploadVideo": () => json({ jobId: "j", error: "already_exists", blob }, 409) });
    await post("Again", video);
    expect(record().embed.video).toEqual(blob);
  });
  it("falls back to the plain upload when the video service refuses", async () => {
    bluesky({ "video.uploadVideo": () => json({ error: "over_limit" }, 400) });
    await post("Still goes out", video);
    expect(record().embed.video).toEqual(blob);
    expect(asked.some((a) => a.url.endsWith("uploadBlob"))).toBe(true);
  });
  it("a link gets its picture card, and words alone stay words", async () => {
    bluesky({});
    await post("New puzzle: smashy.gg/arcade/major");
    expect(record().embed).toMatchObject({ $type: "app.bsky.embed.external", external: { uri: "https://smashy.gg/arcade/major", thumb: blob } });
    bluesky({});
    await post("Who taught you Smash?");
    expect(record().embed).toBeUndefined();
  });
  it("a card's picture failing never stops the post", async () => {
    bluesky({ "repo.uploadBlob": () => json({ message: "no" }, 500) });
    await post("smashy.gg/events");
    expect(record().embed.external.thumb).toBeUndefined();
  });
});
