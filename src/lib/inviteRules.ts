// Which invite code a new player's sign-up uses (round 1593). Pure, so it can be unit-tested; the
// rules that decide whether a code counts live in the database (redeem_invite).

const CODE = /^[A-Z0-9-]{4,32}$/;

/**
 * `typed` is the code box on the Welcome page (only shown while Smashy is invite-only); `linked` is the
 * code an /invite/CODE link left in a cookie. A typed code is required to work; a linked one is only
 * there to give the inviter credit, so a bad one never stops a sign-up.
 */
export function inviteToUse(typed: string | null | undefined, linked: string | null | undefined): { code: string; required: boolean } {
  const t = (typed ?? "").trim();
  if (t) return { code: t, required: true };
  const l = (linked ?? "").trim().toUpperCase();
  return { code: CODE.test(l) ? l : "", required: false };
}
