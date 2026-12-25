import { describe, expect, it } from "vitest";
import { afterSignInTarget, hasLogin, isSignInProvider, oauthRequest, onComingBack, startPath, wantsNewTab } from "@/lib/signinTab";

describe("sign-in in a new tab", () => {
  it("only on a computer's browser", () => {
    expect(wantsNewTab({ inApp: false, mouse: true, installed: false })).toBe(true);
    expect(wantsNewTab({ inApp: true, mouse: true, installed: false })).toBe(false); // the store apps
    expect(wantsNewTab({ inApp: false, mouse: false, installed: false })).toBe(false); // phones and tablets
    expect(wantsNewTab({ inApp: false, mouse: true, installed: true })).toBe(false); // the installed web app
  });

  it("knows only Discord and Google", () => {
    expect(isSignInProvider("discord")).toBe(true);
    expect(isSignInProvider("google")).toBe(true);
    expect(isSignInProvider("apple")).toBe(false);
    expect(isSignInProvider(null)).toBe(false);
  });

  it("builds the new tab's address, with a safe page to come back to", () => {
    expect(startPath("discord", "")).toBe("/auth/start?provider=discord");
    expect(startPath("google", "/host/new?step=2")).toBe("/auth/start?provider=google&next=%2Fhost%2Fnew%3Fstep%3D2");
    expect(startPath("discord", "//evil.com")).toBe("/auth/start?provider=discord");
    expect(startPath("discord", "/signin")).toBe("/auth/start?provider=discord");
  });

  it("asks Supabase the same way as before", () => {
    expect(oauthRequest("discord", "https://smashy.gg")).toEqual({
      provider: "discord",
      options: { redirectTo: "https://smashy.gg/auth/callback?next=/welcome" },
    });
    expect(oauthRequest("google", "https://smashy.gg")).toEqual({
      provider: "google",
      options: { redirectTo: "https://smashy.gg/auth/callback?next=/welcome", queryParams: { prompt: "select_account" } },
    });
  });

  it("tells a login from the note a started sign-in leaves", () => {
    expect(hasLogin("theme=dark; sb-abc-auth-token=base64-xyz")).toBe(true);
    expect(hasLogin("sb-abc-auth-token.0=base64-xyz; sb-abc-auth-token.1=rest")).toBe(true);
    expect(hasLogin("sb-abc-auth-token-code-verifier=v; sb-abc-auth-token-flows-code-verifier=w")).toBe(false);
    expect(hasLogin("")).toBe(false);
  });

  it("coming back to the first tab: only a login that appeared meanwhile moves it on", () => {
    expect(onComingBack({ before: false, now: true })).toBe("finish"); // the message was missed while it slept
    expect(onComingBack({ before: true, now: true })).toBe("forget"); // in by email code here: leave the page alone
    expect(onComingBack({ before: false, now: false })).toBe("wait");
  });

  describe("where the first tab goes afterwards", () => {
    it("stays where it was (a reload) for someone signing back in", () => {
      expect(afterSignInTarget({ needsSetup: false, next: "/events/texas?tab=players", here: "/events/texas?tab=players" })).toBeNull();
      expect(afterSignInTarget({ needsSetup: false, next: "", here: "/arcade" })).toBeNull();
    });
    it("goes to the page the link asked for", () => {
      expect(afterSignInTarget({ needsSetup: false, next: "/host/new", here: "/host" })).toBe("/host/new");
      expect(afterSignInTarget({ needsSetup: false, next: "/host/new", here: "/signin?next=%2Fhost%2Fnew" })).toBe("/host/new");
    });
    it("leaves the sign-in page the usual way", () => {
      expect(afterSignInTarget({ needsSetup: false, next: "", here: "/signin" })).toBe("/welcome");
    });
    it("sends a new account to pick a tag", () => {
      expect(afterSignInTarget({ needsSetup: true, next: "/host/new", here: "/host" })).toBe("/welcome");
    });
    it("never leaves Smashy", () => {
      expect(afterSignInTarget({ needsSetup: false, next: "//evil.com", here: "/arcade" })).toBeNull();
    });
  });
});
