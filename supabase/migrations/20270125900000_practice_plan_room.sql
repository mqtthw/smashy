-- Round 1584: room in the practice plan for whole matchup gameplans in the tree (lib/practiceTree.ts TREE: 800
-- branches, 120,000 characters). The plan document may now be up to 500,000 bytes (it was 60,000).
-- Safe to run again: it only replaces one check.
alter table public.practice_plans drop constraint if exists practice_plans_doc_check;
alter table public.practice_plans add constraint practice_plans_doc_check
  check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 500000);
