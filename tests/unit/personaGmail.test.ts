import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { gmailFailureWhy } from "@/lib/personaGmail";

describe("gmailFailureWhy (/assistant status)", () => {
  it("names the switched-off Gmail API and the step that fixes it (round 1233)", () => {
    const why = gmailFailureWhy(
      "Gmail 403: Gmail API has not been used in project 298632627361 before or it is disabled. Enable it by visiting …",
    );
    expect(why).toMatch(/Gmail API is switched off/);
    expect(why).toMatch(/Step 3\.2/);
  });

  it("sends an expired refresh token to the token steps", () => {
    expect(gmailFailureWhy("Gmail sign-in failed (400: invalid_grant)")).toMatch(/GMAIL_REFRESH_TOKEN/);
  });

  it("calls a timeout a timeout", () => {
    expect(gmailFailureWhy("TimeoutError: The operation was aborted due to timeout")).toMatch(/didn't answer in time/);
  });

  it("keeps anything else short and points at Step 3", () => {
    const why = gmailFailureWhy(`Gmail 500: ${"x".repeat(400)}`);
    expect(why.length).toBeLessThan(200);
    expect(why).toMatch(/Step 3$/);
  });
});
