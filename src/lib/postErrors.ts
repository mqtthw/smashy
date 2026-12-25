import type { MessageKey } from "./i18n/base";

// Turns a database error from saving a post into a message for people, in their language (`t`).
// The database's own messages for its rules are already written for people (its codes P0001 and
// P0429 mark them), so the ones with no phrase of ours are passed on; anything else gets a generic message.
export function postErrorMessage(t: (key: MessageKey) => string, message: string, code?: string): string {
  // The second wording is what editing a post answers.
  if (/contact info|^Posts can't include phone numbers/i.test(message)) return t("feed.err.contact");
  if (/^New accounts can post/.test(message)) return t("feed.err.newAccount");
  if (/too fast/i.test(message)) return t("feed.err.tooFast");
  if (/^Post not found/.test(message)) return t("feed.err.postGone");
  if (code === "P0001" || code === "P0429") return message;
  return t("browse.set.err.postFailed");
}

/**
 * The database refused the post on purpose (one of its rules, codes P0001 and P0429): the person is told why,
 * and it isn't a failure, so it's kept out of the error logs (3 "contact info" refusals showed up there
 * as errors on 2026-12-11).
 */
export function isRuleRefusal(code?: string): boolean {
  return code === "P0001" || code === "P0429";
}
