-- Two things for the member side of launch.
--
-- 1. Coach requests are kept, so a coach can see who reached out (on /coach)
--    instead of only finding them in their inbox. Until now a request was an
--    email plus an analytics event with no message. Locked down like
--    coach_claims: RLS on, no policies, so only the service-role actions
--    (requestCoaching, the coach home) touch it, and they check ownership.
--
-- 2. Everyone already let in counts as approved. Coaches let in by a claim, an
--    invite link, an approved card or the waitlist had their waitlist cleared
--    but stayed vetting_status 'pending', which kept them out of the weekly
--    digest and in the vetting queue. The app now sets both together
--    (lib/let-in.ts); this catches up the accounts that were let in before.

create table if not exists public.coach_requests (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists coach_requests_coach_id_idx
  on public.coach_requests(coach_id, created_at desc);
create index if not exists coach_requests_member_id_idx
  on public.coach_requests(member_id, created_at desc);

alter table public.coach_requests enable row level security;

-- The privilege guard reverts vetting_status for non-service callers, so it's
-- off for this one update.
alter table public.profiles disable trigger profiles_protect_privileged_fields;
update public.profiles
   set vetting_status = 'approved'
 where onboarding_complete
   and waitlisted_at is null
   and archived_at is null
   and vetting_status = 'pending'
   and role in ('candidate', 'coach');
alter table public.profiles enable trigger profiles_protect_privileged_fields;
