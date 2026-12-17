import { describe, expect, it } from "vitest";
import { LAST_SECONDS, SET_AT_MOST, durationFrom, embedSrc, finalMoments, finalsVideo, playMessage, playerFinalsVideo, playingIn, seekMessage } from "@/lib/finalsVideo";
import { FINALS_VIDEOS } from "@/lib/finalsVideos.data";

describe("a major's grand finals video", () => {
  const videos = { melee: { "big-one": { id: "abcdefghijk", at: 120, page: "Big_One/2020/Melee" }, odd: { id: "too-short", page: "Odd" } } };
  it("is found by game and major, with its start and its Liquipedia page", () => {
    expect(finalsVideo("melee", "big-one", videos)).toEqual({ id: "abcdefghijk", at: 120, liquipedia: "https://liquipedia.net/smash/Big_One/2020/Melee" });
  });
  it("is nothing for another game, an unknown major, or an id YouTube wouldn't have", () => {
    expect(finalsVideo("ultimate", "big-one", videos)).toBeNull();
    expect(finalsVideo("melee", "nope", videos)).toBeNull();
    expect(finalsVideo("melee", "odd", videos)).toBeNull();
  });
  it("has a well-formed id and page for every major in the list", () => {
    const all = Object.values(FINALS_VIDEOS).flatMap((m) => Object.values(m));
    expect(all.length).toBeGreaterThan(200);
    for (const v of all) {
      expect(v.id).toMatch(/^[\w-]{11}$/);
      expect(v.page.length).toBeGreaterThan(0);
      if (v.at !== undefined) expect(v.at).toBeGreaterThan(0);
    }
  });
});

describe("a player's grand finals video", () => {
  const videos = { melee: { a: { id: "aaaaaaaaaaa", page: "A" }, b: { id: "bbbbbbbbbbb", page: "B" }, c: { id: "ccccccccccc", page: "C" } } };
  const majors = [
    { slug: "a", name: "A 2015", game: "melee", date: "2015-01-01" },
    { slug: "b", name: "B 2018", game: "melee", date: "2018-01-01" },
    { slug: "c", name: "C 2020", game: "melee", date: "2020-01-01" },
    { slug: "d", name: "D 2022", game: "melee", date: "2022-01-01" },
  ];
  const topTwo = { a: ["p1", "p2"], b: ["p1", "p3"], c: ["p3", "p1"], d: ["p1", "p3"] };
  it("is the latest major they won that has a video", () => {
    expect(playerFinalsVideo("melee", "p1", majors, topTwo, videos)).toMatchObject({ major: "B 2018", video: { id: "bbbbbbbbbbb" } });
  });
  it("is the latest grand finals they lost when no win has a video", () => {
    expect(playerFinalsVideo("melee", "p2", majors, topTwo, videos)).toMatchObject({ major: "A 2015" });
    expect(playerFinalsVideo("melee", "p3", majors, topTwo, videos)).toMatchObject({ major: "C 2020" });
  });
  it("is nothing for a player who was in no grand finals with a video, or in another game", () => {
    expect(playerFinalsVideo("melee", "p9", majors, topTwo, videos)).toBeNull();
    expect(playerFinalsVideo("ultimate", "p1", majors, topTwo, videos)).toBeNull();
  });
});

describe("where the clip starts", () => {
  it("is shortly before the end of a set's own video", () => {
    expect(finalMoments(1200, 0)).toBe(1200 - LAST_SECONDS);
  });
  it("is never before where the grand finals starts", () => {
    expect(finalMoments(60, 0)).toBe(0);
    expect(finalMoments(400, 380)).toBe(380);
  });
  it("is the grand finals' start in a long stream, whose end isn't the set's", () => {
    expect(finalMoments(30000 + SET_AT_MOST + 1, 30000)).toBe(30000);
  });
  it("is the start when the length isn't known", () => {
    expect(finalMoments(0, 90)).toBe(90);
    expect(finalMoments(Number.NaN, 90)).toBe(90);
  });
});

describe("talking to the player", () => {
  it("builds an address that starts at the grand finals and names this site", () => {
    const src = new URL(embedSrc({ id: "abcdefghijk", at: 120, liquipedia: "" }, "https://smashy.gg"));
    expect(src.origin + src.pathname).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk");
    expect(src.searchParams.get("start")).toBe("120");
    expect(src.searchParams.get("origin")).toBe("https://smashy.gg");
    expect(new URL(embedSrc({ id: "abcdefghijk", at: 0, liquipedia: "" }, "https://smashy.gg")).searchParams.has("start")).toBe(false);
  });
  it("reads the video's length from the player's message, as text or as an object", () => {
    expect(durationFrom(JSON.stringify({ event: "infoDelivery", info: { duration: 812.4 } }))).toBe(812.4);
    expect(durationFrom({ event: "initialDelivery", info: { duration: 30 } })).toBe(30);
  });
  it("ignores messages without a length", () => {
    expect(durationFrom("not json")).toBeNull();
    expect(durationFrom(JSON.stringify({ event: "infoDelivery", info: { currentTime: 3 } }))).toBeNull();
    expect(durationFrom(JSON.stringify({ info: { duration: 0 } }))).toBeNull();
    expect(durationFrom(null)).toBeNull();
  });
  it("tells when the player starts playing", () => {
    expect(playingIn(JSON.stringify({ event: "infoDelivery", info: { playerState: 1 } }))).toBe(true);
    expect(playingIn(JSON.stringify({ event: "infoDelivery", info: { playerState: 5 } }))).toBe(false);
    expect(playingIn("not json")).toBe(false);
  });
  it("asks the player to go to a second", () => {
    expect(JSON.parse(seekMessage(725))).toMatchObject({ event: "command", func: "seekTo", args: [725, true] });
    expect(JSON.parse(playMessage())).toMatchObject({ event: "command", func: "playVideo" });
  });
});
