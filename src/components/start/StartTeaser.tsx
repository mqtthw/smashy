// The Feed's way to the page made for a new member (round 1696). Most people join in the middle of something and go
// straight back to it, so they never see "You're in". One row for their first two weeks, and closing it is for good.
import Link from "next/link";
import { connection } from "next/server";
import DismissableTeaser from "@/components/mysets/DismissableTeaser";
import Icon from "@/components/ui/Icon";
import { unixNow } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { isNewMember } from "@/lib/madeForYou";
import { getMyJoinDate } from "@/lib/viewer";

export default async function StartTeaser({ userId }: { userId: string }) {
  await connection();
  if (!isNewMember(await getMyJoinDate(userId), unixNow() * 1000)) return null;
  const t = await getT();
  return (
    <DismissableTeaser id={userId} store="smashy.start.dismissed" label={t("ui.dismiss")}>
      <Link href="/start" className="card flex items-center gap-3 py-2.5 pr-12 pl-4 hover:bg-surface">
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{t("feed.start.title")}</span>
          <span className="block text-meta text-muted">{t("feed.start.teaser")}</span>
        </span>
        <span aria-hidden="true" className="teaser-arrow"><Icon name="arrowRight" /></span>
      </Link>
    </DismissableTeaser>
  );
}
