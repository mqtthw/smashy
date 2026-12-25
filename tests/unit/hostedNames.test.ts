// Which bracket names go out with a copy to Challonge (a public site).
import { describe, expect, it } from "vitest";
import { copyName, hiddenFromGuests } from "@/lib/hostedNames";

const account = { handle: "fox" };
const noAccount = { handle: "" };

describe("a bracket entry a signed-out visitor can't see", () => {
  it("is a teen's account: it comes back, without its profile", () => {
    expect(hiddenFromGuests(account, noAccount)).toBe(true);
  });
  it("is a team with a teen: it doesn't come back", () => {
    expect(hiddenFromGuests(noAccount, undefined)).toBe(true);
  });
  it("isn't an adult, a walk-in or an ordinary team", () => {
    expect(hiddenFromGuests(account, account)).toBe(false);
    expect(hiddenFromGuests(noAccount, noAccount)).toBe(false);
  });
});

describe("the name that goes out with a copy", () => {
  const teen = { tag: "Kid", handle: "kid" };
  const team = { tag: "Kid / Fox", handle: "" };
  it("hides an account or a team visitors can't see", () => {
    expect(copyName(4, teen, { handle: "" }, undefined)).toBe("Player 4");
    expect(copyName(2, team, undefined, undefined)).toBe("Player 2");
    expect(copyName(3, undefined, undefined, undefined)).toBe("Player 3");
  });
  it("uses the tag when visitors see it too", () => {
    expect(copyName(1, { tag: "Fox", handle: "fox" }, { handle: "fox" }, undefined)).toBe("Fox");
    expect(copyName(1, { tag: "Walk-in", handle: "" }, { handle: "" }, undefined)).toBe("Walk-in");
  });
  it("uses the name the host typed for the PR first", () => {
    expect(copyName(4, teen, { handle: "" }, " KidPR ")).toBe("KidPR");
    expect(copyName(1, { tag: "Fox", handle: "fox" }, { handle: "fox" }, "  ")).toBe("Fox");
  });
});
