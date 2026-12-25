import { describe, expect, it } from "vitest";
import { translate, type MessageKey } from "@/lib/i18n/core";
import { isRuleRefusal, postErrorMessage } from "@/lib/postErrors";

const en = (key: MessageKey) => translate("en", key);
const ja = (key: MessageKey) => translate("ja", key);

describe("postErrorMessage", () => {
  it("words the safety and rate-limit messages, hides everything else", () => {
    expect(postErrorMessage(en, "Sharing or asking for contact info isn't allowed here.", "P0001")).toMatch(/contact info/);
    expect(postErrorMessage(en, "Posts can't include phone numbers, emails or social handles.", "P0001")).toMatch(/contact info/); // editing
    expect(postErrorMessage(en, "You're posting too fast. Wait a minute and try again.", "P0429")).toMatch(/too fast/);
    const newAccount = "New accounts can post 10 times an hour in their first week. Try again in a bit.";
    expect(postErrorMessage(en, newAccount)).toBe(newAccount);
    expect(postErrorMessage(en, 'duplicate key value violates unique constraint "x"')).toBe("Couldn't post that. Please try again.");
  });
  it("answers in the player's language", () => {
    for (const [message, key] of [
      ["Sharing or asking for contact info isn't allowed here.", "feed.err.contact"],
      ["You're posting too fast. Wait a minute and try again.", "feed.err.tooFast"],
      ["New accounts can post 10 times an hour in their first week. Try again in a bit.", "feed.err.newAccount"],
      ["Post not found", "feed.err.postGone"],
      ["something broke", "browse.set.err.postFailed"],
    ] as const) {
      expect(postErrorMessage(ja, message)).toBe(ja(key));
      expect(ja(key)).not.toBe(en(key));
    }
  });
  it("passes on the database's other rule messages (by their code), and words a missing post plainly", () => {
    expect(postErrorMessage(en, "That reply isn't available.", "P0001")).toBe("That reply isn't available.");
    expect(postErrorMessage(en, "Replies can't have replies", "P0001")).toBe("Replies can't have replies");
    expect(postErrorMessage(en, "Post not found", "P0001")).toBe("That post isn't available anymore.");
    // The same words without a rule code (an unexpected failure) stay hidden.
    expect(postErrorMessage(en, "relation does not exist", "42P01")).toBe("Couldn't post that. Please try again.");
  });
});

describe("isRuleRefusal", () => {
  it("is true only for the database's own rule codes", () => {
    expect(isRuleRefusal("P0001")).toBe(true);
    expect(isRuleRefusal("P0429")).toBe(true);
    expect(isRuleRefusal("23505")).toBe(false);
    expect(isRuleRefusal("57014")).toBe(false);
    expect(isRuleRefusal(undefined)).toBe(false);
  });
});
