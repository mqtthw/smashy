// Smashy's English is American (Matthew, 2026-12-10: "Practise" on the improve page was a spelling mistake to
// him). This catches the common British forms creeping back into the site's own words.
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";

const BRITISH = /\b(practis(e|es|ed|ing)|\w*colour\w*|favour\w*|armour\w*|centre[sd]?|defence|offence|cancell(ed|ing)|travell(ed|ing)|grey(ed)?|(organ|real|recogn|priorit|summar|custom|optim)is(e|ed|es|ing))\b/i;

describe("American spelling", () => {
  it("has no British spellings in the English text", () => {
    const found = Object.entries(en).flatMap(([key, text]) => (BRITISH.test(String(text)) ? [`${key}: ${String(text).match(BRITISH)?.[0]}`] : []));
    expect(found).toEqual([]);
  });
});
