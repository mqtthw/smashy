import { describe, expect, it } from "vitest";
import { signInNext } from "@/lib/signinNext";

describe("where the sign-in page goes afterwards", () => {
  it("uses the address's own page first", () => {
    expect(signInNext("/host/new", false, undefined)).toBe("/host/new");
    expect(signInNext("/host/new", true, "/events")).toBe("/host/new");
  });
  it("after a failed try, keeps the page that try was heading to", () => {
    expect(signInNext(undefined, true, "/host/new")).toBe("/host/new");
    expect(signInNext(undefined, true, undefined)).toBe("");
  });
  it("ignores an old cookie on an ordinary visit, and never leaves Smashy", () => {
    expect(signInNext(undefined, false, "/host/new")).toBe("");
    expect(signInNext("//evil.com", true, "//evil.com")).toBe("");
  });
});
