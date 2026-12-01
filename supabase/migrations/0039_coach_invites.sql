-- One invite per coach listing: the secret that makes a claim link personal,
-- and when the admin last marked the coach as asked.
--
-- A claim link carrying a valid token hands the listing over whatever email
-- the coach signs up with (most curated listings have no email to match), and
-- lets them in without the waitlist, since they were invited.
--
-- Its own table rather than columns on coaches: coach rows are sent to the
-- browser on every listing, and the token must never ride along. RLS is on
-- with no policies, so only the service role (the admin client) can read it.

create table if not exists public.coach_invites (
  coach_id uuid primary key references public.coaches(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
    || replace(gen_random_uuid()::text, '-', ''),
  invited_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.coach_invites enable row level security;

-- Every existing listing gets its token now; new ones get theirs the first
-- time the admin coaches tab loads.
insert into public.coach_invites (coach_id)
select id from public.coaches
on conflict (coach_id) do nothing;
