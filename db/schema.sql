-- Agent Pro database schema (PostgreSQL 15+, e.g. Supabase).
-- Safe to run more than once: `npm run db:setup` applies it.
--
-- Every agent-owned table has owner_id, and the app filters every query by the logged-in agent.
-- Row Level Security is switched on with no policies, so Supabase's public REST API (anon key)
-- can read nothing; only the server, connecting with DATABASE_URL, can.

create table if not exists agents (
  id            uuid primary key,
  name          text not null,
  phone         text not null default '',
  email         text not null unique,
  agency        text not null default '',
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  agent_id   uuid not null references agents(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_agent_idx on sessions(agent_id);

create table if not exists listings (
  id             uuid primary key,
  owner_id       uuid references agents(id) on delete cascade,
  title          text not null default '',
  deal_type      text not null default 'sale',
  property_type  text not null default 'apartment',
  price          double precision,
  currency       text not null default 'MNT',
  district       text not null default '',
  address        text not null default '',
  area_sqm       double precision,
  rooms          double precision,
  bathrooms      double precision,
  floor          text not null default '',
  year_built     double precision,
  description    text not null default '',
  features       text[] not null default '{}',
  images         text[] not null default '{}',
  agent_name     text not null default '',
  agent_phone    text not null default '',
  status         text not null default 'draft',
  posted_at      timestamptz,
  sold_price     double precision,
  commission_pct double precision,
  sold_at        timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists listings_owner_idx on listings(owner_id, updated_at desc);
create index if not exists listings_status_idx on listings(status);

-- Every uploaded photo and who uploaded it. The files themselves live in Supabase Storage
-- (or data/uploads when running locally without it).
create table if not exists photos (
  name       text primary key,
  owner_id   uuid not null references agents(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists photos_owner_idx on photos(owner_id);

create table if not exists clients (
  id             uuid primary key,
  owner_id       uuid not null references agents(id) on delete cascade,
  name           text not null,
  phone          text not null default '',
  need           text not null default 'buy',
  property_type  text not null default '',
  budget         double precision,
  district       text not null default '',
  rooms          double precision,
  stage          text not null default 'new',
  source         text not null default '',
  next_follow_up timestamptz,
  notes          jsonb not null default '[]',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists clients_owner_idx on clients(owner_id, updated_at desc);

create table if not exists viewings (
  id         uuid primary key,
  owner_id   uuid not null references agents(id) on delete cascade,
  listing_id text not null,
  client_id  text not null default '',
  at         timestamptz not null,
  status     text not null default 'scheduled',
  note       text not null default '',
  feedback   text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists viewings_owner_idx on viewings(owner_id, at);

create table if not exists ai_usage (
  id            uuid primary key,
  agent_id      uuid not null references agents(id) on delete cascade,
  at            timestamptz not null default now(),
  feature       text not null,
  model         text not null,
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd      double precision not null default 0,
  credits       integer not null default 0,
  cache_hit     boolean not null default false,
  listing_id    text
);
create index if not exists ai_usage_agent_idx on ai_usage(agent_id, at desc);

create table if not exists ai_cache (
  key        text primary key,
  value      jsonb not null,
  created_at timestamptz not null default now()
);

alter table agents   enable row level security;
alter table sessions enable row level security;
alter table listings enable row level security;
alter table photos   enable row level security;
alter table clients  enable row level security;
alter table viewings enable row level security;
alter table ai_usage enable row level security;
alter table ai_cache enable row level security;
