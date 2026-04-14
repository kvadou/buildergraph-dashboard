-- Profiles
create table profiles (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  github_id text,
  profile_data jsonb not null default '{}',
  availability jsonb not null default '{}',
  contact jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Inbound matches (from remote agent queries)
create table inbound_matches (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id),
  agent_name text,
  job_title text not null,
  company text,
  description text not null default '',
  score numeric not null default 0,
  match_level text not null default 'Weak',
  reasons jsonb not null default '[]',
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);

-- Sponsored listings
create table sponsored_listings (
  id text primary key,
  profile_id uuid not null references profiles(id),
  company text not null,
  role text not null,
  url text not null,
  description text not null default '',
  tier text not null default 'boost' check (tier in ('boost', 'featured', 'premium')),
  status text not null default 'pending_review' check (status in ('pending_review', 'active', 'paused', 'expired', 'rejected')),
  target_skills jsonb not null default '[]',
  contact_email text,
  budget jsonb,
  metrics jsonb not null default '{"impressions": 0, "views": 0, "pursues": 0, "passes": 0}',
  submitted_at timestamptz not null default now(),
  expires_at timestamptz
);

-- Feedback decisions (pursue/pass)
create table feedback_decisions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id),
  source text not null check (source in ('inbound', 'pipeline', 'sponsored')),
  source_id text,
  url text not null,
  company text not null default '',
  title text not null default '',
  score numeric not null default 0,
  decision text not null check (decision in ('pursue', 'pass')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- Match logs (analytics)
create table match_logs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id),
  tool_name text not null,
  request_data jsonb not null default '{}',
  response_summary jsonb not null default '{}',
  agent_ip text,
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_inbound_matches_profile on inbound_matches(profile_id, created_at desc);
create index idx_inbound_matches_reviewed on inbound_matches(profile_id, reviewed) where not reviewed;
create index idx_sponsored_listings_profile on sponsored_listings(profile_id, status);
create index idx_feedback_decisions_profile on feedback_decisions(profile_id, created_at desc);
create index idx_match_logs_profile on match_logs(profile_id, created_at desc);

-- RLS
alter table profiles enable row level security;
alter table inbound_matches enable row level security;
alter table sponsored_listings enable row level security;
alter table feedback_decisions enable row level security;
alter table match_logs enable row level security;

-- Public read on profiles (it's public data)
create policy "profiles_public_read" on profiles for select using (true);

-- Public insert on inbound_matches, sponsored_listings, match_logs (MCP endpoint writes)
create policy "inbound_matches_public_insert" on inbound_matches for insert with check (true);
create policy "inbound_matches_owner_read" on inbound_matches for select using (
  profile_id in (select id from profiles where github_id = auth.jwt()->>'sub')
);
create policy "inbound_matches_owner_update" on inbound_matches for update using (
  profile_id in (select id from profiles where github_id = auth.jwt()->>'sub')
);

create policy "sponsored_public_insert" on sponsored_listings for insert with check (true);
create policy "sponsored_public_read_metrics" on sponsored_listings for select using (true);
create policy "sponsored_owner_update" on sponsored_listings for update using (
  profile_id in (select id from profiles where github_id = auth.jwt()->>'sub')
);

create policy "match_logs_public_insert" on match_logs for insert with check (true);
create policy "match_logs_owner_read" on match_logs for select using (
  profile_id in (select id from profiles where github_id = auth.jwt()->>'sub')
);

create policy "feedback_owner_all" on feedback_decisions for all using (
  profile_id in (select id from profiles where github_id = auth.jwt()->>'sub')
);

-- Enable realtime for dashboard
alter publication supabase_realtime add table inbound_matches;
alter publication supabase_realtime add table sponsored_listings;
alter publication supabase_realtime add table match_logs;
