-- Le Dard d'Or : schéma initial. Tout passe par les routes serveur (service_role).

create table themes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  theme_id uuid not null references themes(id) on delete cascade,
  format text not null,
  content jsonb not null,
  points int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_at timestamptz not null default now()
);

create table quiz_items (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes(id) on delete cascade,
  position int not null,
  kind text not null check (kind in ('question', 'scores', 'title')),
  question_id uuid null references questions(id) on delete set null,
  label text null
);
create index quiz_items_quiz_position on quiz_items (quiz_id, position);

create table games (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  code text unique not null,
  quiz_id uuid not null references quizzes(id),
  host_channel text not null,
  state jsonb not null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  ended_at timestamptz null
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  name text not null,
  color text not null,
  position int not null
);
create index teams_game on teams (game_id, position);

create table players (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  game_id uuid not null references games(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  nickname text not null,
  token_hash text not null,
  created_at timestamptz not null default now()
);
create unique index players_game_token on players (game_id, token_hash);

create table answer_attempts (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  game_id uuid not null references games(id) on delete cascade,
  round_key text not null,
  player_id uuid not null references players(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  text text not null,
  accepted boolean not null,
  created_at timestamptz not null default now()
);
create index answer_attempts_round on answer_attempts (game_id, round_key, created_at desc);

create table round_wins (
  game_id uuid not null references games(id) on delete cascade,
  round_key text not null,
  team_id uuid not null references teams(id) on delete cascade,
  player_id uuid null references players(id) on delete set null,
  answer text not null,
  source text not null check (source in ('auto', 'host')),
  created_at timestamptz not null default now(),
  primary key (game_id, round_key)
);

create table score_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  points int not null,
  reason text not null,
  round_key text null,
  created_at timestamptz not null default now()
);
create index score_events_game on score_events (game_id);

create table played_questions (
  question_id uuid not null references questions(id) on delete cascade,
  game_id uuid not null references games(id) on delete cascade,
  played_at timestamptz not null default now(),
  primary key (question_id, game_id)
);

-- RLS partout, aucune politique anon/authenticated.
alter table themes enable row level security;
alter table questions enable row level security;
alter table quizzes enable row level security;
alter table quiz_items enable row level security;
alter table games enable row level security;
alter table teams enable row level security;
alter table players enable row level security;
alter table answer_attempts enable row level security;
alter table round_wins enable row level security;
alter table score_events enable row level security;
alter table played_questions enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- touchGame : version+1 inconditionnel, une seule instruction.
create function touch_game(p_game_id uuid) returns int
language sql
as $$
  update games set version = version + 1 where id = p_game_id returning version;
$$;
revoke all on function touch_game(uuid) from public, anon, authenticated;
grant execute on function touch_game(uuid) to service_role;

-- Bucket média, lecture publique (chemins en UUID).
insert into storage.buckets (id, name, public) values ('media', 'media', true)
on conflict (id) do nothing;
