-- Smashy the assistant looks for Bluesky posts it could help with (docs/persona/, Matthew 2026-12-05: "1 + 2 now").
-- Each hourly run, smashy.gg searches Bluesky for a few phrases (newcomers asking about Melee, Ultimate, locals,
-- Slippi) and puts new posts in persona_inbox (source 'bluesky'). The hourly task drafts a reply for the useful
-- ones (target 'bluesky_reply'); Matthew approves it in #smashy-drafts and smashy.gg posts it as @smashy.gg.
-- Bluesky replies are never sent without Matthew's tap.
--
-- Only widens two CHECK rules; nothing is changed or deleted. Safe to run again.

alter table public.persona_inbox drop constraint if exists persona_inbox_source_check;
alter table public.persona_inbox
  add constraint persona_inbox_source_check check (source in ('gmail', 'help_form', 'discord', 'x', 'bluesky'));

alter table public.persona_drafts drop constraint if exists persona_drafts_target_check;
alter table public.persona_drafts
  add constraint persona_drafts_target_check
  check (target in ('gmail_reply', 'email', 'discord_reply', 'social', 'x_reply', 'bluesky_reply'));
