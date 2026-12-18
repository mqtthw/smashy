import { describe, expect, it } from "vitest";
import { inviteToUse } from "@/lib/inviteRules";

describe("which invite code a sign-up uses", () => {
  it("a typed code (private beta) is used as typed and has to work", () => {
    expect(inviteToUse(" smash-abcde ", "SMASH-LINK2")).toEqual({ code: "smash-abcde", required: true });
  });
  it("with no code box, the invite link's code is used, and a bad one never blocks joining", () => {
    expect(inviteToUse("", "smash-7kq2x")).toEqual({ code: "SMASH-7KQ2X", required: false });
    expect(inviteToUse(null, undefined)).toEqual({ code: "", required: false });
  });
  it("a cookie that isn't shaped like a code is ignored", () => {
    for (const bad of ["x", "SMASH 7KQ2X", "<script>", "A".repeat(33), "'; drop table"]) expect(inviteToUse("", bad).code).toBe("");
  });
});
