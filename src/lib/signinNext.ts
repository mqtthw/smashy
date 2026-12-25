import { safeReturnPath } from "@/lib/returnTo";

/**
 * Where the /signin page sends someone afterwards ("" for the usual welcome): the address's own ?next=. After a
 * failed or canceled try the address only says what went wrong, so it's the page that try remembered (its cookie);
 * on an ordinary visit an old cookie counts for nothing.
 */
export function signInNext(fromAddress: unknown, failed: boolean, remembered: string | undefined): string {
  return safeReturnPath(fromAddress) ?? (failed ? safeReturnPath(remembered) : null) ?? "";
}
