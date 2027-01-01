// The email switch with this member's own answer (round 1697). Nothing shows while the site has no key to send with.
import { emailRemindersOn } from "@/lib/emailReminders";
import EmailSwitch from "./EmailSwitch";

export default async function EmailReminders({ userId, button }: { userId: string; button?: boolean }) {
  const on = await emailRemindersOn(userId).catch(() => null);
  if (on === null || (button && on)) return null;
  return <EmailSwitch on={on} button={button} />;
}
