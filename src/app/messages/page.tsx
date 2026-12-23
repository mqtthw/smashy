import InboxTime from "@/components/messages/InboxTime";
import { unixNow } from "@/lib/format";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInPath } from "@/lib/returnTo";
import { Suspense } from "react";
import InboxLive from "@/components/messages/InboxLive";
import EmptyNote from "@/components/social/EmptyNote";
import PageHeader from "@/components/ui/PageHeader";
import Avatar from "@/components/ui/Avatar";
import EmptyState from "@/components/ui/EmptyState";
import { conversationName, getInbox, type InboxEntry } from "@/lib/messages";
import { getUserId } from "@/lib/supabase/server";
import { hasBirthday } from "@/lib/viewer";
import AddBirthday from "@/components/AddBirthday";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import Icon from "@/components/ui/Icon";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey, Values } from "@/lib/i18n/core";

type TFn = (key: MessageKey, values?: Values) => string;

/** conversationName, with its fallbacks ("Group chat", "Deleted account") in the visitor's language. */
function chatName(c: InboxEntry, t: TFn) {
  if (c.kind === "group") return c.title ?? t("play.msg.groupChat");
  return c.members[0]?.tag ?? t("play.msg.deletedAccount");
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.messages"), robots: { index: false } };
}



function preview(c: InboxEntry, t: TFn) {
  if (!c.lastBody && !c.lastHasImage && !c.lastDeleted) return t("play.msg.noMessages");
  const body = c.lastDeleted ? t("play.msg.unsent") : c.lastBody || t("play.msg.photo");
  const text = c.lastHasImage && c.lastBody ? t("play.msg.photoWith", { text: body }) : body;
  return c.lastFromMe ? t("play.msg.you", { text }) : text;
}

function Row({ c, t }: { c: InboxEntry; t: TFn }) {
  const name = chatName(c, t);
  return (
    <li>
      <Link href={`/messages/${c.id}`} className="inbox-row" data-unread={c.unread > 0 && !c.muted ? "" : undefined}>
        {c.kind === "direct" ? (
          <Avatar name={name} src={c.members[0]?.avatarUrl} className="h-11 w-11" />
        ) : (
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] bg-surface-2 text-xl"><Icon name="users" /></span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={`truncate ${c.unread ? "font-bold" : "font-semibold"}`}>{name}</span>
            {c.kind === "group" && <span className="shrink-0 text-meta text-muted">{t("play.msg.people", { n: c.members.length + 1 })}</span>}
            {c.muted && <span className="shrink-0 text-meta text-muted" title={t("play.msg.muted")}><Icon name="bellOff" label={t("play.msg.muted")} /></span>}
            <span className="ml-auto shrink-0 text-meta text-muted"><InboxTime iso={c.lastMessageAt} serverNow={unixNow()} /></span>
          </span>
          <span className={`block truncate text-sm ${c.unread ? "font-semibold text-foreground" : "text-muted"}`}>{preview(c, t)}</span>
        </span>
        {c.unread > 0 && (
          <span className={`flex min-w-5 items-center justify-center rounded-[3px] px-1.5 text-[11px] font-bold leading-5 ${c.muted ? "bg-surface-2 text-muted" : "bg-[var(--action)] text-white"}`} aria-label={t("play.msg.unread", { n: c.unread })}>
            {c.unread > 99 ? "99+" : c.unread}
          </span>
        )}
      </Link>
    </li>
  );
}

async function Inbox({ tab, q }: { tab: "chats" | "requests"; q: string }) {
  const userId = await getUserId();
  if (!userId) redirect(signInPath("/messages"));
  const [t, lang, birthday] = await Promise.all([getT(), getLang(), hasBirthday(userId)]);
  const needle = q.trim().toLowerCase().replace(/^@/, "");
  const all = (await getInbox(userId)).filter(
    (c) => !needle || conversationName(c).toLowerCase().includes(needle) || c.members.some((m) => m.handle.includes(needle) || m.tag.toLowerCase().includes(needle)),
  );
  const chats = all.filter((c) => c.status === "active");
  const requests = all.filter((c) => c.status === "request");
  const list = tab === "requests" ? requests : chats;
  return (
    <LangProvider lang={lang}>
      <InboxLive />
      {/* Messages need a birthday on file (round 692): say so up front, with the form (round 696). */}
      {!birthday && (
        <div className="px-4 pb-3">
          <AddBirthday currentYear={new Date().getFullYear()} next="/messages" title={t("people.birthday.toMessageTitle")} body={t("people.birthday.toMessageBody")} />
        </div>
      )}
      <Form action="/messages" role="search" className="search-bar mx-4 mb-2">
        {tab === "requests" && <input type="hidden" name="tab" value="requests" />}
        <label htmlFor="inbox-q" className="sr-only">{t("play.msg.search")}</label>
        <Icon name="search" className="search-bar-icon" />
        <input key={q} id="inbox-q" name="q" defaultValue={q} placeholder={t("play.msg.search")} className="field w-full" autoComplete="off" enterKeyHint="search" />
      </Form>
      <nav aria-label={t("play.msg.inbox")} className="subtabs border-b border-line px-4">
        {(["chats", "requests"] as const).map((k) => (
          <Link
            key={k}
            href={k === "chats" ? "/messages" : "/messages?tab=requests"}
            aria-current={tab === k ? "page" : undefined}
            className="subtab"
          >
            {k === "chats" ? t("play.msg.chats") : requests.length ? t("play.msg.requestsCount", { n: requests.length }) : t("play.msg.requests")}
          </Link>
        ))}
      </nav>
      {list.length === 0 ? (
        needle ? (
          <EmptyNote icon="search">
            {tab === "requests" ? t("play.msg.noRequestsMatch") : t("play.msg.noChatsMatch")}{" "}
            <Link href={tab === "requests" ? "/messages?tab=requests" : "/messages"} className="link">{t("media.reels.searchClear")}</Link>
          </EmptyNote>
        ) : (
          <div className="p-4">
            {tab === "requests"
              ? <EmptyState title={t("play.msg.noRequests")} body={t("play.msg.noRequestsBody")} />
              : <EmptyState title={t("play.msg.noChats")} body={t("play.msg.noChatsBody")} action={<Link href="/messages/new" className="btn btn-md btn-outline">{t("play.msg.new")}</Link>} />}
          </div>
        )
      ) : (
        <ul className="card mx-4 my-3 divide-y divide-line overflow-hidden">{list.map((c) => <Row key={c.id} c={c} t={t} />)}</ul>
      )}
    </LangProvider>
  );
}

export default async function MessagesPage(props: PageProps<"/messages">) {
  return (
    <section className="flex flex-col">
      <div className="px-4 pt-4 pb-3">
        <PageHeader title={<T k="play.msg.title" />} action={<Link href="/messages/new" className="btn btn-md btn-primary"><T k="play.msg.new" /></Link>} />
      </div>
      <Suspense fallback={<CardListSkeleton />}>
        <InboxWithTab searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}

async function InboxWithTab({ searchParams }: { searchParams: PageProps<"/messages">["searchParams"] }) {
  const { tab, q } = await searchParams;
  return <Inbox tab={tab === "requests" ? "requests" : "chats"} q={typeof q === "string" ? q.slice(0, 40) : ""} />;
}
