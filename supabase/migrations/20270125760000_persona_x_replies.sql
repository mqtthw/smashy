-- Smashy the assistant can draft replies to tweets (docs/persona/, Matthew 2026-12-04: "Yes, build it").
-- Matthew pastes a tweet's link with /assistant reply in Discord; smashy.gg reads the tweet's text from X's free
-- embed service into persona_inbox (source 'x'); the hourly task drafts a reply (target 'x_reply'); Matthew
-- approves it and taps "Open X to reply", which opens X's reply box with the text filled in. No X API, no cost.
--
-- Only widens two CHECK rules; nothing is changed or deleted. Safe to run again.

alter table public.persona_inbox drop constraint if exists persona_inbox_source_check;
alter table public.persona_inbox
  add constraint persona_inbox_source_check check (source in ('gmail', 'help_form', 'discord', 'x'));

alter table public.persona_drafts drop constraint if exists persona_drafts_target_check;
alter table public.persona_drafts
  add constraint persona_drafts_target_check check (target in ('gmail_reply', 'email', 'discord_reply', 'social', 'x_reply'));
