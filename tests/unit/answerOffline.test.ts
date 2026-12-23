import { describe, expect, it } from "vitest";
import { answerOffline } from "@/lib/answerOffline";

type State = { error?: string; ok?: number };
const form = new FormData();
const offline = () => ({ error: "offline" });

describe("answerOffline", () => {
  it("passes the server's answer through", async () => {
    expect(await answerOffline<State>(async () => ({ ok: 1 }), offline)({}, form)).toEqual({ ok: 1 });
  });
  it("turns a lost connection into an answer", async () => {
    expect(await answerOffline<State>(async () => { throw new TypeError("Failed to fetch"); }, offline)({ ok: 5 }, form)).toEqual({ error: "offline" });
  });
  it("lets a redirect through", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/signin;307;" });
    await expect(answerOffline<State>(async () => { throw redirect; }, offline)({}, form)).rejects.toBe(redirect);
  });
});
