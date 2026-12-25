import { describe, expect, it, vi } from "vitest";
import { translate, type MessageKey } from "@/lib/i18n/core";

vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => (key: MessageKey) => translate("ja", key) }));

const { actionProblem } = await import("@/lib/actionProblem");

describe("actionProblem", () => {
  it("says its own two messages in the visitor's language", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await actionProblem({ code: "23503", message: "violates foreign key" })).toEqual({ error: translate("ja", "play.err.goneDeleted") });
    expect(await actionProblem({ code: "57014", message: "canceling statement" })).toEqual({ error: translate("ja", "common.tryAgain") });
  });
  it("passes the database's rule messages on, and says nothing when there's nothing to say", async () => {
    expect(await actionProblem({ code: "P0001", message: "Join that scene to use its emojis." })).toEqual({ error: "Join that scene to use its emojis." });
    expect(await actionProblem({ code: "23505", message: "duplicate key" })).toEqual({});
    expect(await actionProblem(null)).toEqual({});
  });
});
