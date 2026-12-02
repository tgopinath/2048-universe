-- 2048 UNIVERSE · core schema
-- Principle: clients can READ public data and write only harmless self-owned rows.
-- Scores, sessions, match results, XP and ranks are written ONLY by the
-- `submit-game` edge function (service role) after replaying every move.

create extension if not exists pgcrypto;

-- ───────── users & profiles ─────────
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'player' check (role in ('player','admin','banned')),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table public.player_profiles (
  id uuid primary key references public.users(id) on delete cascade,
  player_code text unique not null default upper(substr(encode(gen_random_bytes(5),'hex'),1,8)),
  username text not null check (char_length(username) between 2 and 18),
  country char(2) not null default 'IN',
  avatar int not null default 0,
  frame text not null default 'cyan',
  theme text not null default 'cyan',
  tile_skin text not null default 'neon',
  board_skin text not null default 'default',
  is_public boolean not null default true,
  xp int not null default 0,
  rating int not null default 1200,
  online_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.player_profiles (lower(username));

create table public.player_statistics (
  player_id uuid primary key references public.users(id) on delete cascade,
  games int not null default 0, wins int not null default 0, losses int not null default 0,
  play_sec bigint not null default 0, merges bigint not null default 0,
  best_score int not null default 0, best_tile int not null default 0,
  streak int not null default 0, best_streak int not null default 0,
  mp_wins int not null default 0, mp_losses int not null default 0,
  levels_completed int not null default 0,
  updated_at timestamptz not null default now()
);

-- new auth user → users + profile + stats
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id) values (new.id);
  insert into public.player_profiles (id, username)
    values (new.id, coalesce(nullif(new.raw_user_meta_data->>'username',''), 'Player' || floor(random()*9000+1000)::text));
  insert into public.player_statistics (player_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin');
$$;

-- ───────── modes, levels, sessions ─────────
create table public.game_modes (
  id text primary key, name text not null, ranked boolean not null default false, enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb
);
insert into public.game_modes (id, name, ranked) values
  ('classic','Classic',true),('time-30','Time Attack 30s',true),('time-60','Time Attack 60s',true),('time-120','Time Attack 2m',true),
  ('time-300','Time Attack 5m',true),('survival','Survival',true),('daily','Daily Challenge',true),('level','Level Journey',false),
  ('battle','Multiplayer',true),('tournament','Tournament',true),('challenge','Friend Challenge',false),('custom','Custom Board',false);

create table public.campaign_levels (
  level int primary key check (level between 1 and 100),
  world int not null, overrides jsonb not null default '{}'::jsonb -- admin difficulty tuning
);
insert into public.campaign_levels (level, world) select g, ceil(g/10.0)::int from generate_series(1,100) g;

create table public.player_level_progress (
  player_id uuid references public.users(id) on delete cascade, level int references public.campaign_levels(level),
  stars int not null default 0, best_score int not null default 0, completed_at timestamptz,
  primary key (player_id, level)
);

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.users(id) on delete cascade,
  mode text not null references public.game_modes(id),
  seed bigint not null,
  day date not null default (now() at time zone 'utc')::date,
  score int not null, max_tile int not null, merges int not null, moves int not null,
  duration_sec int not null, result text not null check (result in ('won','lost','quit')),
  match_id uuid, tournament_id uuid,
  moves_hash text not null,
  verified boolean not null default true,
  created_at timestamptz not null default now(),
  unique (player_id, moves_hash) -- duplicate submissions are rejected
);
create index on public.game_sessions (mode, day, score desc);
create index on public.game_sessions (player_id, created_at desc);

create table public.game_moves (
  session_id uuid primary key references public.game_sessions(id) on delete cascade,
  moves text not null -- u/d/l/r encoded; replayable
);

-- ───────── multiplayer ─────────
create table public.multiplayer_matches (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('1v1','2v2')),
  source text not null default 'queue' check (source in ('queue','room','tournament')),
  room_code text unique,
  seed bigint not null default floor(random()*4294967295)::bigint,
  duration_sec int not null default 120,
  status text not null default 'waiting' check (status in ('waiting','live','finished','cancelled')),
  start_at timestamptz, ends_at timestamptz,
  winner_team int, tournament_id uuid,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now()
);
create index on public.multiplayer_matches (status, start_at);

create table public.multiplayer_participants (
  match_id uuid references public.multiplayer_matches(id) on delete cascade,
  player_id uuid references public.users(id) on delete cascade,
  team int not null default 1,
  score int, max_tile int, finished boolean not null default false, dnf boolean not null default false,
  rating_before int, rating_delta int,
  joined_at timestamptz not null default now(),
  primary key (match_id, player_id)
);
create index on public.multiplayer_participants (player_id);

create table public.match_queue (
  player_id uuid primary key references public.users(id) on delete cascade,
  kind text not null check (kind in ('1v1','2v2')),
  rating int not null, joined_at timestamptz not null default now()
);

-- ───────── social ─────────
create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.users(id) on delete cascade,
  to_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  unique (from_id, to_id), check (from_id <> to_id)
);
create table public.friendships (
  a uuid references public.users(id) on delete cascade,
  b uuid references public.users(id) on delete cascade,
  kind text not null default 'friend' check (kind in ('friend','follow')),
  created_at timestamptz not null default now(),
  primary key (a, b, kind)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.users(id) on delete cascade,
  to_id uuid references public.users(id) on delete cascade,
  base_mode text not null, seed bigint not null, target int not null, time_sec int,
  status text not null default 'open' check (status in ('open','accepted','rejected','completed','expired')),
  from_score int, to_score int,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);

create table public.clans (
  id uuid primary key default gen_random_uuid(),
  name text unique not null check (char_length(name) between 3 and 24),
  tag text unique not null check (char_length(tag) between 2 and 5),
  owner_id uuid not null references public.users(id),
  is_private boolean not null default false,
  xp int not null default 0,
  created_at timestamptz not null default now()
);
create table public.clan_members (
  clan_id uuid references public.clans(id) on delete cascade,
  player_id uuid unique references public.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','officer','member')),
  joined_at timestamptz not null default now(),
  primary key (clan_id, player_id)
);

-- ───────── tournaments ─────────
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null, name text not null,
  kind text not null check (kind in ('daily','weekly','monthly','knockout','group')),
  mode text not null default 'classic', seed bigint not null,
  starts_at timestamptz not null, ends_at timestamptz not null,
  max_players int, reward_xp int not null default 0,
  status text not null default 'scheduled' check (status in ('scheduled','live','finished','cancelled')),
  created_at timestamptz not null default now()
);
create table public.tournament_participants (
  tournament_id uuid references public.tournaments(id) on delete cascade,
  player_id uuid references public.users(id) on delete cascade,
  best_score int not null default 0, attempts int not null default 0, points int not null default 0,
  bracket_round int, eliminated boolean not null default false, placement int,
  joined_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);

-- ───────── gamification ─────────
create table public.achievements (id text primary key, name text not null, description text not null, xp int not null default 0, reward text);
create table public.player_achievements (
  player_id uuid references public.users(id) on delete cascade, achievement_id text references public.achievements(id),
  unlocked_at timestamptz not null default now(), primary key (player_id, achievement_id)
);
create table public.rewards (id text primary key, kind text not null, name text not null, source text not null);
create table public.player_inventory (
  player_id uuid references public.users(id) on delete cascade, reward_id text references public.rewards(id),
  acquired_at timestamptz not null default now(), primary key (player_id, reward_id)
);
create table public.daily_missions (
  day date not null, idx int not null, label text not null, target int not null, xp int not null, primary key (day, idx)
);
create table public.mission_progress (
  player_id uuid references public.users(id) on delete cascade, day date not null, idx int not null,
  progress int not null default 0, claimed boolean not null default false,
  primary key (player_id, day, idx)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.users(id) on delete cascade,
  title text not null, body text not null default '', href text, read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (player_id, created_at desc);

-- ───────── admin ─────────
create table public.announcements (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null,
  starts_at timestamptz not null default now(), ends_at timestamptz, created_by uuid references public.users(id)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.users(id) on delete cascade,
  kind text not null, -- 'invalid_replay','speed','duplicate','daily_attempts','manual'
  detail jsonb not null default '{}'::jsonb, resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ═════════ Row Level Security ═════════
alter table public.users enable row level security;
alter table public.player_profiles enable row level security;
alter table public.player_statistics enable row level security;
alter table public.game_modes enable row level security;
alter table public.campaign_levels enable row level security;
alter table public.player_level_progress enable row level security;
alter table public.game_sessions enable row level security;
alter table public.game_moves enable row level security;
alter table public.multiplayer_matches enable row level security;
alter table public.multiplayer_participants enable row level security;
alter table public.match_queue enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.challenges enable row level security;
alter table public.clans enable row level security;
alter table public.clan_members enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_participants enable row level security;
alter table public.achievements enable row level security;
alter table public.player_achievements enable row level security;
alter table public.rewards enable row level security;
alter table public.player_inventory enable row level security;
alter table public.daily_missions enable row level security;
alter table public.mission_progress enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;
alter table public.reports enable row level security;

create policy "own user row" on public.users for select using (id = auth.uid() or public.is_admin());
create policy "admin manages users" on public.users for update using (public.is_admin());

create policy "public or own profile" on public.player_profiles for select using (is_public or id = auth.uid() or public.is_admin());
-- cosmetic/self fields only; xp & rating are protected by the trigger below
create policy "update own profile" on public.player_profiles for update using (id = auth.uid()) with check (id = auth.uid());
create or replace function public.protect_profile() returns trigger language plpgsql as $$
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' and not public.is_admin() then
    new.xp := old.xp; new.rating := old.rating; new.player_code := old.player_code;
  end if;
  return new;
end $$;
create trigger protect_profile before update on public.player_profiles for each row execute function public.protect_profile();

create policy "stats readable" on public.player_statistics for select using (
  player_id = auth.uid() or exists (select 1 from public.player_profiles p where p.id = player_id and p.is_public) or public.is_admin());
create policy "modes readable" on public.game_modes for select using (true);
create policy "admin modes" on public.game_modes for all using (public.is_admin());
create policy "levels readable" on public.campaign_levels for select using (true);
create policy "admin levels" on public.campaign_levels for all using (public.is_admin());
create policy "own progress" on public.player_level_progress for select using (player_id = auth.uid());
create policy "own sessions" on public.game_sessions for select using (player_id = auth.uid() or public.is_admin());
create policy "own moves" on public.game_moves for select using (exists (select 1 from public.game_sessions s where s.id = session_id and (s.player_id = auth.uid() or public.is_admin())));
-- no insert/update policies on sessions: only the service role (edge function) writes them

create policy "matches visible" on public.multiplayer_matches for select using (
  status in ('live','finished') or exists (select 1 from public.multiplayer_participants mp where mp.match_id = id and mp.player_id = auth.uid()));
create policy "participants visible" on public.multiplayer_participants for select using (true);
create policy "own queue" on public.match_queue for select using (player_id = auth.uid());

create policy "requests involving me" on public.friend_requests for select using (from_id = auth.uid() or to_id = auth.uid());
create policy "send request" on public.friend_requests for insert with check (from_id = auth.uid() and status = 'pending');
create policy "my friendships" on public.friendships for select using (a = auth.uid() or b = auth.uid());
create policy "follow" on public.friendships for insert with check (a = auth.uid() and kind = 'follow');
create policy "unfollow/unfriend" on public.friendships for delete using (a = auth.uid() or b = auth.uid());

create policy "my challenges" on public.challenges for select using (from_id = auth.uid() or to_id = auth.uid());
create policy "create challenge" on public.challenges for insert with check (from_id = auth.uid());
create policy "respond challenge" on public.challenges for update using (to_id = auth.uid()) with check (to_id = auth.uid());

create policy "clans readable" on public.clans for select using (not is_private or exists (select 1 from public.clan_members m where m.clan_id = id and m.player_id = auth.uid()));
create policy "members readable" on public.clan_members for select using (true);

create policy "tournaments readable" on public.tournaments for select using (true);
create policy "admin tournaments" on public.tournaments for all using (public.is_admin());
create policy "tp readable" on public.tournament_participants for select using (true);

create policy "achievements readable" on public.achievements for select using (true);
create policy "pa readable" on public.player_achievements for select using (true);
create policy "rewards readable" on public.rewards for select using (true);
create policy "own inventory" on public.player_inventory for select using (player_id = auth.uid());
create policy "missions readable" on public.daily_missions for select using (true);
create policy "admin missions" on public.daily_missions for all using (public.is_admin());
create policy "own mission progress" on public.mission_progress for select using (player_id = auth.uid());
create policy "own notifications" on public.notifications for select using (player_id = auth.uid());
create policy "read notifications" on public.notifications for update using (player_id = auth.uid());
create policy "announcements readable" on public.announcements for select using (starts_at <= now() and (ends_at is null or ends_at > now()) or public.is_admin());
create policy "admin announcements" on public.announcements for all using (public.is_admin());
create policy "admin reports" on public.reports for all using (public.is_admin());

-- realtime: participants (match found), notifications
alter publication supabase_realtime add table public.multiplayer_participants, public.notifications, public.multiplayer_matches;

-- ═════════ RPCs ═════════

-- Leaderboards: global / country / friends / clan / mode, by period. Only verified sessions count.
create or replace function public.leaderboard(p_board text, p_period text, p_offset int default 0, p_search text default null)
returns table (rank bigint, player_id uuid, username text, avatar int, country char(2), score int, xp int, wins int, win_pct numeric)
language sql stable security definer set search_path = public as $$
  with me as (select country from player_profiles where id = auth.uid()),
  scope as (
    select s.player_id, max(s.score) as score
    from game_sessions s
    where s.verified
      and (p_board in ('global','country','friends','clan') or s.mode = p_board or (p_board = 'time' and s.mode like 'time-%'))
      and case p_period
            when 'daily' then s.day = (now() at time zone 'utc')::date
            when 'weekly' then s.created_at > now() - interval '7 days'
            when 'monthly' then s.created_at > now() - interval '30 days'
            else true end
    group by s.player_id
  )
  select row_number() over (order by sc.score desc, p.xp desc) as rank, p.id, p.username, p.avatar, p.country, sc.score, p.xp, st.wins,
         case when st.games > 0 then round(100.0 * st.wins / st.games, 1) else 0 end
  from scope sc
  join player_profiles p on p.id = sc.player_id and p.is_public
  join player_statistics st on st.player_id = p.id
  where (p_board <> 'country' or p.country = (select country from me))
    and (p_board <> 'friends' or p.id = auth.uid() or exists (select 1 from friendships f where f.kind = 'friend' and ((f.a = auth.uid() and f.b = p.id) or (f.b = auth.uid() and f.a = p.id))))
    and (p_board <> 'clan' or p.id in (select cm.player_id from clan_members cm where cm.clan_id = (select clan_id from clan_members where player_id = auth.uid())))
    and (p_search is null or p.username ilike '%' || p_search || '%' or p.player_code = upper(p_search))
  order by sc.score desc, p.xp desc
  offset greatest(0, p_offset) limit 25;
$$;

create or replace function public.my_global_rank() returns bigint language sql stable security definer set search_path = public as $$
  with best as (select player_id, max(score) s from game_sessions where verified group by player_id)
  select count(*) + 1 from best where s > coalesce((select s from best where player_id = auth.uid()), -1)
    and exists (select 1 from best where player_id = auth.uid());
$$;

create or replace function public.friend_leaderboard()
returns table (username text, avatar int, score int, online boolean)
language sql stable security definer set search_path = public as $$
  select p.username, p.avatar, coalesce(st.best_score,0), coalesce(p.online_at > now() - interval '2 minutes', false)
  from player_profiles p join player_statistics st on st.player_id = p.id
  where p.id = auth.uid() or p.id in (
    select case when f.a = auth.uid() then f.b else f.a end from friendships f where f.kind = 'friend' and (f.a = auth.uid() or f.b = auth.uid()))
  order by 3 desc limit 10;
$$;

create or replace function public.heartbeat() returns void language sql security definer set search_path = public as $$
  update player_profiles set online_at = now() where id = auth.uid();
  update users set last_seen = now() where id = auth.uid();
$$;

create or replace function public.search_players(p_q text)
returns table (id uuid, username text, avatar int, country char(2), player_code text, xp int, online boolean)
language sql stable security definer set search_path = public as $$
  select id, username, avatar, country, player_code, xp, coalesce(online_at > now() - interval '2 minutes', false)
  from player_profiles where is_public and id <> auth.uid() and (username ilike '%' || p_q || '%' or player_code = upper(p_q))
  order by xp desc limit 20;
$$;

create or replace function public.respond_friend_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r friend_requests;
begin
  select * into r from friend_requests where id = p_id and to_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'request not found'; end if;
  update friend_requests set status = case when p_accept then 'accepted' else 'rejected' end where id = p_id;
  if p_accept then
    insert into friendships (a, b, kind) values (r.from_id, r.to_id, 'friend') on conflict do nothing;
    insert into notifications (player_id, title, body, href) select r.from_id, 'Friend request accepted', username || ' is now your friend', '/friends/' from player_profiles where id = r.to_id;
  end if;
end $$;

-- Matchmaking: rating window widens the longer you wait; SKIP LOCKED makes pairing race-free.
create or replace function public.join_queue(p_kind text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); my_rating int; need int := case when p_kind = '2v2' then 4 else 2 end;
  picked uuid[]; m uuid; i int;
begin
  if me is null then raise exception 'sign in required'; end if;
  delete from match_queue where joined_at < now() - interval '3 minutes';
  select rating into my_rating from player_profiles where id = me;
  insert into match_queue (player_id, kind, rating) values (me, p_kind, my_rating)
    on conflict (player_id) do update set kind = excluded.kind, rating = excluded.rating, joined_at = now();
  select array_agg(player_id) into picked from (
    select player_id from match_queue
    where kind = p_kind and abs(rating - my_rating) <= 150 + extract(epoch from (now() - joined_at))::int * 10
    order by (player_id = me) desc, joined_at
    limit need for update skip locked) q;
  if coalesce(array_length(picked, 1), 0) < need or not (me = any(picked)) then return null; end if;
  insert into multiplayer_matches (kind, source, status, start_at, ends_at)
    values (p_kind, 'queue', 'live', now() + interval '6 seconds', now() + interval '126 seconds') returning id into m;
  for i in 1..need loop
    insert into multiplayer_participants (match_id, player_id, team, rating_before)
      select m, picked[i], case when need = 2 then i else ((i - 1) % 2) + 1 end, rating from player_profiles where id = picked[i];
  end loop;
  delete from match_queue where player_id = any(picked);
  return m;
end $$;

create or replace function public.leave_queue() returns void language sql security definer set search_path = public as $$
  delete from match_queue where player_id = auth.uid();
$$;

create or replace function public.create_room(p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare code text := upper(substr(encode(gen_random_bytes(3),'hex'),1,5)); m uuid;
begin
  if auth.uid() is null then raise exception 'sign in required'; end if;
  insert into multiplayer_matches (kind, source, room_code, created_by) values (p_kind, 'room', code, auth.uid()) returning id into m;
  insert into multiplayer_participants (match_id, player_id, team, rating_before) select m, auth.uid(), 1, rating from player_profiles where id = auth.uid();
  return code;
end $$;

create or replace function public.join_room(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare mm multiplayer_matches; n int; need int;
begin
  select * into mm from multiplayer_matches where room_code = upper(p_code) and status = 'waiting' for update;
  if not found then raise exception 'room not found or already started'; end if;
  need := case when mm.kind = '2v2' then 4 else 2 end;
  select count(*) into n from multiplayer_participants where match_id = mm.id;
  if not exists (select 1 from multiplayer_participants where match_id = mm.id and player_id = auth.uid()) then
    if n >= need then raise exception 'room is full'; end if;
    insert into multiplayer_participants (match_id, player_id, team, rating_before)
      select mm.id, auth.uid(), case when need = 2 then 2 else (n % 2) + 1 end, rating from player_profiles where id = auth.uid();
    n := n + 1;
  end if;
  if n >= need then
    update multiplayer_matches set status = 'live', start_at = now() + interval '8 seconds', ends_at = now() + interval '8 seconds' + make_interval(secs => duration_sec) where id = mm.id;
  end if;
  return mm.id;
end $$;

-- After the deadline any participant can close the match; missing results become DNF.
create or replace function public.close_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare mm multiplayer_matches; t1 int; t2 int; k int := 32; r1 numeric; r2 numeric; e1 numeric;
begin
  select * into mm from multiplayer_matches where id = p_match for update;
  if mm.status <> 'live' then return; end if;
  if now() < mm.ends_at + interval '15 seconds' and exists (select 1 from multiplayer_participants where match_id = p_match and not finished) then return; end if;
  update multiplayer_participants set dnf = true, score = coalesce(score, 0), finished = true where match_id = p_match and not finished;
  select coalesce(sum(score),0) into t1 from multiplayer_participants where match_id = p_match and team = 1;
  select coalesce(sum(score),0) into t2 from multiplayer_participants where match_id = p_match and team = 2;
  update multiplayer_matches set status = 'finished', winner_team = case when t1 > t2 then 1 when t2 > t1 then 2 else 0 end where id = p_match;
  if mm.source <> 'room' then
    select avg(rating_before) into r1 from multiplayer_participants where match_id = p_match and team = 1;
    select avg(rating_before) into r2 from multiplayer_participants where match_id = p_match and team = 2;
    e1 := 1 / (1 + power(10, (r2 - r1) / 400));
    update multiplayer_participants mp set rating_delta = round(k * ((case when (t1 > t2) = (mp.team = 1) and t1 <> t2 then 1 when t1 = t2 then 0.5 else 0 end) - case when mp.team = 1 then e1 else 1 - e1 end))
      where match_id = p_match;
    update player_profiles p set rating = p.rating + mp.rating_delta from multiplayer_participants mp where mp.match_id = p_match and mp.player_id = p.id;
  end if;
  update player_statistics st set mp_wins = mp_wins + case when m.winner_team = mp.team then 1 else 0 end,
                                  mp_losses = mp_losses + case when m.winner_team <> mp.team and m.winner_team <> 0 then 1 else 0 end
    from multiplayer_participants mp join multiplayer_matches m on m.id = mp.match_id
    where mp.match_id = p_match and st.player_id = mp.player_id;
end $$;

-- Entering a scheduled event creates it on first entry (server picks the seed).
create or replace function public.join_tournament(p_slug text, p_name text default null, p_kind text default null, p_start timestamptz default null, p_end timestamptz default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare t tournaments;
begin
  if auth.uid() is null then raise exception 'sign in required'; end if;
  select * into t from tournaments where slug = p_slug;
  if not found then
    if p_slug !~ '^(daily|weekly|monthly|knockout|group)-[0-9-]{7,10}$' or p_start is null or p_end is null
       or p_end <= p_start or p_end - p_start > interval '4 days' or p_start > now() + interval '35 days' then
      raise exception 'unknown tournament';
    end if;
    insert into tournaments (slug, name, kind, seed, starts_at, ends_at, reward_xp, status)
      values (p_slug, coalesce(p_name, p_slug), coalesce(p_kind, split_part(p_slug, '-', 1)), floor(random()*4294967295)::bigint, p_start, p_end, 300, 'scheduled')
      on conflict (slug) do nothing;
    select * into t from tournaments where slug = p_slug;
  end if;
  if now() > t.ends_at then raise exception 'tournament is over'; end if;
  if t.max_players is not null and (select count(*) from tournament_participants where tournament_id = t.id) >= t.max_players then raise exception 'tournament is full'; end if;
  insert into tournament_participants (tournament_id, player_id) values (t.id, auth.uid()) on conflict do nothing;
  return t.seed;
end $$;

create or replace function public.create_clan(p_name text, p_tag text, p_private boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if exists (select 1 from clan_members where player_id = auth.uid()) then raise exception 'leave your clan first'; end if;
  insert into clans (name, tag, owner_id, is_private) values (p_name, upper(p_tag), auth.uid(), p_private) returning id into c;
  insert into clan_members (clan_id, player_id, role) values (c, auth.uid(), 'owner');
  return c;
end $$;
create or replace function public.join_clan(p_clan uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from clans where id = p_clan and is_private) then raise exception 'clan is invite-only'; end if;
  insert into clan_members (clan_id, player_id) values (p_clan, auth.uid());
end $$;
create or replace function public.leave_clan() returns void language sql security definer set search_path = public as $$
  delete from clan_members where player_id = auth.uid() and role <> 'owner';
$$;
create or replace function public.clan_leaderboard()
returns table (id uuid, name text, tag text, members bigint, score bigint)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.tag, count(cm.player_id), coalesce(sum(st.best_score),0)
  from clans c left join clan_members cm on cm.clan_id = c.id left join player_statistics st on st.player_id = cm.player_id
  where not c.is_private group by c.id order by 5 desc limit 50;
$$;

-- Admin dashboard metrics (admins only)
create or replace function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return jsonb_build_object(
    'users', (select count(*) from users),
    'dau', (select count(*) from users where last_seen > now() - interval '1 day'),
    'mau', (select count(*) from users where last_seen > now() - interval '30 days'),
    'games', (select count(*) from game_sessions),
    'matches', (select count(*) from multiplayer_matches where status = 'finished'),
    'avg_session_sec', (select coalesce(round(avg(duration_sec)),0) from game_sessions where created_at > now() - interval '30 days'),
    'completion_rate', (select coalesce(round(100.0 * count(*) filter (where not dnf) / nullif(count(*),0), 1), 0) from multiplayer_participants),
    'tournament_players', (select count(distinct player_id) from tournament_participants),
    'retention_d7', (select coalesce(round(100.0 * count(*) filter (where last_seen > created_at + interval '7 days') / nullif(count(*),0), 1),0) from users where created_at < now() - interval '7 days'),
    'popular_modes', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select mode, count(*) n from game_sessions where created_at > now() - interval '30 days' group by mode order by n desc limit 8) x),
    'daily_games', (select coalesce(jsonb_agg(x order by day), '[]'::jsonb) from (select day, count(*) n from game_sessions where day > (now() - interval '14 days')::date group by day) x),
    'open_reports', (select count(*) from reports where not resolved)
  );
end $$;
