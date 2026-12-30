-- ==========================================
-- 1. TABLES
-- ==========================================

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text,
  difficulty_mode text not null default 'cozy'
    check (difficulty_mode in ('cozy', 'balanced', 'strict')),
  total_xp integer not null default 0 check (total_xp >= 0),
  streak_count integer not null default 0 check (streak_count >= 0),
  last_study_date date,
  created_at timestamptz not null default now()
);

create table public.village_plots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plot_index integer not null check (plot_index between 1 and 6),
  building_type text not null default 'empty'
    check (building_type in ('empty', 'starter_hut', 'library', 'bakery', 'garden', 'observatory', 'fish_pond')),
  level integer not null default 0 check (level >= 0),
  unique (user_id, plot_index)
);

create table public.cats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Mochi',
  assigned_plot_index integer check (assigned_plot_index between 1 and 6),
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  fed_until timestamptz,
  created_at timestamptz not null default now()
);

create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  due_date timestamptz not null,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cat_id uuid references public.cats(id) on delete set null,
  deadline_id uuid references public.deadlines(id) on delete set null,
  target_minutes integer not null check (target_minutes between 1 and 120),
  difficulty_snapshot text not null check (difficulty_snapshot in ('cozy', 'balanced', 'strict')),
  status text not null default 'active'
    check (status in ('active', 'paused', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  total_paused_seconds integer not null default 0 check (total_paused_seconds >= 0),
  ended_at timestamptz,
  xp_awarded integer not null default 0,
  fish_awarded integer not null default 0
);

-- Indexes for fast RLS queries at scale
create index idx_village_plots_user on public.village_plots(user_id);
create index idx_cats_user on public.cats(user_id);
create index idx_deadlines_user on public.deadlines(user_id);
create index idx_study_sessions_user on public.study_sessions(user_id);
create unique index if not exists one_open_session_per_user
  on public.study_sessions(user_id)
  where status in ('active', 'paused');

-- ==========================================
-- 2. ROW-LEVEL SECURITY (RLS)
-- ==========================================

alter table public.profiles enable row level security;
alter table public.village_plots enable row level security;
alter table public.cats enable row level security;
alter table public.deadlines enable row level security;
alter table public.study_sessions enable row level security;

-- Read-only policies for game state (mutations happen via secure RPCs only)
create policy "Users view own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users view own plots"
  on public.village_plots for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users view own cats"
  on public.cats for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users view own sessions"
  on public.study_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

-- Deadlines allow direct user CRUD on their own rows
create policy "Users manage own deadlines"
  on public.deadlines for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ==========================================
-- 3. AUTO-ONBOARDING TRIGGER ON SIGNUP
-- ==========================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta_username text := btrim(coalesce(new.raw_user_meta_data->>'username', ''), E' \t\n\r\f\v');
  v_username text;
begin
  if char_length(v_meta_username) between 2 and 20 then
    v_username := v_meta_username;
  else
    v_username := coalesce(nullif(split_part(new.email, '@', 1), ''), 'Villager');
  end if;

  insert into public.profiles (id, username)
  values (new.id, v_username);

  -- Create starter cat
  insert into public.cats (user_id, name, assigned_plot_index)
  values (new.id, 'Mochi', 1);

  -- Create 6 preplanned plots (Plot 1 starts as Starter Hut)
  insert into public.village_plots (user_id, plot_index, building_type, level)
  values
    (new.id, 1, 'starter_hut', 1),
    (new.id, 2, 'empty', 0),
    (new.id, 3, 'empty', 0),
    (new.id, 4, 'empty', 0),
    (new.id, 5, 'empty', 0),
    (new.id, 6, 'empty', 0);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next_username text := nullif(split_part(new.email, '@', 1), '');
begin
  if v_next_username is not null then
    update public.profiles
    set username = v_next_username
    where id = new.id
      and (username is null or btrim(username) = '' or username = 'Villager');
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email and new.email is not null)
  execute function public.handle_user_email_updated();

-- ==========================================
-- 4. SERVER-SIDE ANTI-CHEAT RPC FUNCTIONS
-- ==========================================

-- Update difficulty safely
create or replace function public.update_difficulty_mode(p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_mode not in ('cozy', 'balanced', 'strict') then
    raise exception 'Invalid difficulty mode';
  end if;

  update public.profiles
  set difficulty_mode = p_mode
  where id = auth.uid();
end;
$$;

-- Update custom username safely (2..20 trimmed characters)
create or replace function public.update_username(p_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_username text := btrim(coalesce(p_username, ''), E' \t\n\r\f\v');
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;
  if char_length(v_clean_username) < 2 or char_length(v_clean_username) > 20 then
    raise exception 'Username must be between 2 and 20 characters';
  end if;

  update public.profiles
  set username = v_clean_username
  where id = v_user_id;

  if not found then raise exception 'Profile not found'; end if;

  return v_clean_username;
end;
$$;

-- Feed a cat for 25 fish to grant 24h Purring (2x building perk multiplier)
create or replace function public.feed_cat(p_cat_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_fish integer;
  v_fed_until timestamptz;
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;

  -- Always lock profile before cat row to prevent deadlocks
  select fish into v_fish
  from public.profiles where id = v_user_id for update;

  if not found then raise exception 'Profile not found'; end if;

  perform 1
  from public.cats
  where id = p_cat_id and user_id = v_user_id
  for update;

  if not found then raise exception 'Cat not found'; end if;

  if v_fish < 25 then
    raise exception 'Not enough fish (need 25, have %)', v_fish;
  end if;

  v_fed_until := now() + interval '24 hours';

  update public.profiles
  set fish = fish - 25
  where id = v_user_id;

  update public.cats
  set fed_until = v_fed_until
  where id = p_cat_id and user_id = v_user_id;

  return jsonb_build_object(
    'id', p_cat_id,
    'fed_until', v_fed_until,
    'fish_spent', 25,
    'remaining_fish', v_fish - 25
  );
end;
$$;

-- Start a new study session (blocks concurrent sessions)
create or replace function public.start_study_session(
  p_target_minutes integer,
  p_cat_id uuid,
  p_deadline_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_difficulty text;
  v_session_id uuid;
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;
  if p_target_minutes < 5 or p_target_minutes > 120 then
    raise exception 'Duration must be between 5 and 120 minutes';
  end if;

  if exists (
    select 1 from public.study_sessions
    where user_id = v_user_id and status in ('active', 'paused')
  ) then
    raise exception 'An active or paused session already exists';
  end if;

  if not exists (
    select 1 from public.cats where id = p_cat_id and user_id = v_user_id
  ) then
    raise exception 'Invalid cat';
  end if;

  select difficulty_mode into v_difficulty
  from public.profiles where id = v_user_id;

  insert into public.study_sessions (
    user_id, cat_id, deadline_id, target_minutes, difficulty_snapshot
  )
  values (
    v_user_id, p_cat_id, p_deadline_id, p_target_minutes, v_difficulty
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

-- Pause session (triggered on tab-leave in Balanced mode)
create or replace function public.pause_study_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions%rowtype;
  v_elapsed_seconds integer;
begin
  select * into v_session
  from public.study_sessions
  where id = p_session_id
    and user_id = auth.uid()
    and status = 'active'
  for update;

  if not found then
    return;
  end if;

  v_elapsed_seconds := extract(epoch from (now() - v_session.started_at))::integer
                       - v_session.total_paused_seconds;

  if v_elapsed_seconds >= (v_session.target_minutes * 60) - 5 then
    raise exception 'Target reached; complete instead';
  end if;

  update public.study_sessions
  set status = 'paused', paused_at = now()
  where id = p_session_id;
end;
$$;

-- Resume session (caps total pause time at 15 mins / 900 secs + staffed Garden bonus)
create or replace function public.resume_study_session(p_session_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.study_sessions%rowtype;
  v_pause_delta integer;
  v_new_total_paused integer;
  v_garden_bonus_seconds integer := 0;
  v_pause_limit_seconds integer;
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;

  select * into v_session
  from public.study_sessions
  where id = p_session_id and user_id = v_user_id and status = 'paused'
  for update;

  if not found then raise exception 'Paused session not found'; end if;

  select coalesce(sum(
    least(vp.level, 3) * 120 * (
      case when exists (
        select 1 from public.cats c
        where c.user_id = v_user_id
          and c.assigned_plot_index = vp.plot_index
          and c.fed_until > now()
      ) then 2 else 1 end
    )
  ), 0)
  into v_garden_bonus_seconds
  from public.village_plots vp
  where vp.user_id = v_user_id
    and vp.building_type = 'garden'
    and vp.level > 0
    and exists (
      select 1 from public.cats c
      where c.user_id = v_user_id
        and c.assigned_plot_index = vp.plot_index
    );

  v_pause_limit_seconds := 900 + v_garden_bonus_seconds;
  v_pause_delta := greatest(0, extract(epoch from (now() - v_session.paused_at))::integer);
  v_new_total_paused := v_session.total_paused_seconds + v_pause_delta;

  if v_new_total_paused > v_pause_limit_seconds then
    perform public.abandon_study_session(p_session_id);
    return 'expired';
  end if;

  update public.study_sessions
  set status = 'active',
      paused_at = null,
      total_paused_seconds = v_new_total_paused
  where id = p_session_id;

  return 'active';
end;
$$;

-- Abandon session (applies Cozy / Balanced / Strict punishment)
create or replace function public.abandon_study_session(p_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions%rowtype;
  v_reference_time timestamptz;
  v_elapsed_seconds integer;
  v_potential_xp integer;
  v_penalty integer := 0;
begin
  select * into v_session
  from public.study_sessions
  where id = p_session_id
    and user_id = auth.uid()
    and status in ('active', 'paused')
  for update;

  if not found then raise exception 'Open session not found'; end if;

  -- Use paused_at for paused sessions so expired pause time does not count as study time
  v_reference_time := case
    when v_session.status = 'paused' and v_session.paused_at is not null then v_session.paused_at
    else now()
  end;
  v_elapsed_seconds := extract(epoch from (v_reference_time - v_session.started_at))::integer
                       - v_session.total_paused_seconds;

  if v_elapsed_seconds >= (v_session.target_minutes * 60) - 5 then
    raise exception 'Target reached; complete instead';
  end if;

  v_potential_xp := v_session.target_minutes * 10;

  if v_session.difficulty_snapshot = 'balanced' then
    v_penalty := floor(v_potential_xp * 0.25);
  elsif v_session.difficulty_snapshot = 'strict' then
    v_penalty := floor(v_potential_xp * 0.50);
  end if;

  update public.study_sessions
  set status = 'abandoned', ended_at = now(), xp_awarded = -v_penalty
  where id = p_session_id;

  update public.profiles
  set total_xp = greatest(0, total_xp - v_penalty),
      streak_count = case
        when v_session.difficulty_snapshot = 'strict' then 0
        else streak_count
      end
  where id = auth.uid();

  return -v_penalty;
end;
$$;

-- ==========================================
-- PHASE 4 MIGRATION: CURRENCY, CLOCK SYNC & VILLAGE RPCS
-- ==========================================

-- 1. Separate spendable currency (fish) from lifetime XP
alter table public.profiles
  add column if not exists fish integer not null default 0 check (fish >= 0);

-- 2. Server clock sync RPC (eliminates client clock-skew bugs across devices)
create or replace function public.get_server_time()
returns timestamptz
language sql
volatile
security definer
set search_path = ''
as $$
  select now();
$$;

-- 3. Update complete_study_session to award lifetime XP and spendable fish with staffed perks
drop function if exists public.complete_study_session(uuid);
create or replace function public.complete_study_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.study_sessions%rowtype;
  v_elapsed_seconds integer;
  v_base integer;
  v_has_boss_quest boolean := false;
  v_boss_pct integer := 0;
  v_hut_pct integer := 0;
  v_library_pct integer := 0;
  v_bakery_pct integer := 0;
  v_observatory_pct integer := 0;
  v_fish_pond_flat integer := 0;
  v_fish_flat integer := 0;
  v_xp_awarded integer;
  v_fish_awarded integer;
  v_today date := (now() at time zone 'utc')::date;
  v_last_date date;
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;

  select * into v_session
  from public.study_sessions
  where id = p_session_id and user_id = v_user_id
  for update;

  if not found then raise exception 'Session not found'; end if;
  if v_session.status = 'completed' then
    return jsonb_build_object(
      'xp_awarded', v_session.xp_awarded,
      'fish_awarded', v_session.fish_awarded
    );
  end if;
  if v_session.status <> 'active' then raise exception 'Active session not found'; end if;

  v_elapsed_seconds := extract(epoch from (now() - v_session.started_at))::integer
                       - v_session.total_paused_seconds;

  if v_elapsed_seconds < (v_session.target_minutes * 60) - 5 then
    raise exception 'Session has not reached target duration yet';
  end if;

  -- Aggregate staffed building perks (each plot counts at most once)
  select
    coalesce(sum(case when vp.building_type = 'starter_hut' then least(vp.level, 3) * 2 * p.mult else 0 end), 0),
    coalesce(sum(case when vp.building_type = 'library' then least(vp.level, 3) * 5 * p.mult else 0 end), 0),
    coalesce(sum(case when vp.building_type = 'bakery' then least(vp.level, 3) * 5 * p.mult else 0 end), 0),
    coalesce(sum(case when vp.building_type = 'observatory' then least(vp.level, 3) * 5 * p.mult else 0 end), 0),
    coalesce(sum(case
      when vp.building_type = 'fish_pond' then
        (case least(vp.level, 3) when 1 then 15 when 2 then 30 else 50 end) * p.mult
      else 0
    end), 0)
  into v_hut_pct, v_library_pct, v_bakery_pct, v_observatory_pct, v_fish_pond_flat
  from public.village_plots vp
  cross join lateral (
    select case when exists (
      select 1 from public.cats c
      where c.user_id = v_user_id
        and c.assigned_plot_index = vp.plot_index
        and c.fed_until > now()
    ) then 2 else 1 end as mult
  ) p
  where vp.user_id = v_user_id
    and vp.level > 0
    and exists (
      select 1 from public.cats c
      where c.user_id = v_user_id
        and c.assigned_plot_index = vp.plot_index
    );

  v_base := v_session.target_minutes * 10;
  v_has_boss_quest := v_session.deadline_id is not null and exists (
    select 1 from public.deadlines
    where id = v_session.deadline_id and user_id = v_user_id and completed = false
  );
  v_boss_pct := case when v_has_boss_quest then 20 + v_observatory_pct else 0 end;

  v_xp_awarded := (v_base * (100 + v_boss_pct + v_hut_pct + v_library_pct)) / 100;
  v_fish_flat := case when v_session.target_minutes >= 25 then v_fish_pond_flat else 0 end;
  v_fish_awarded := ((v_base * (100 + v_boss_pct + v_hut_pct + v_bakery_pct)) / 100) + v_fish_flat;

  update public.study_sessions
  set status = 'completed',
      ended_at = now(),
      xp_awarded = v_xp_awarded,
      fish_awarded = v_fish_awarded
  where id = p_session_id;

  select last_study_date into v_last_date
  from public.profiles where id = v_user_id for update;

  update public.profiles
  set total_xp = total_xp + v_xp_awarded,
      fish = fish + v_fish_awarded,
      streak_count = case
        when v_last_date = v_today then greatest(streak_count, 1)
        when v_last_date = v_today - 1 then streak_count + 1
        else 1
      end,
      last_study_date = v_today
  where id = v_user_id;

  if v_session.cat_id is not null then
    update public.cats
    set xp = xp + v_xp_awarded,
        level = 1 + floor((xp + v_xp_awarded) / 500)
    where id = v_session.cat_id and user_id = v_user_id;
  end if;

  return jsonb_build_object(
    'xp_awarded', v_xp_awarded,
    'fish_awarded', v_fish_awarded
  );
end;
$$;

-- 4. Build or upgrade a village plot (server-validated cost & level cap)
create or replace function public.upgrade_village_plot(
  p_plot_index integer,
  p_building_type text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_fish integer;
  v_plot public.village_plots%rowtype;
  v_new_type text;
  v_cost integer;
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;
  if p_plot_index < 1 or p_plot_index > 6 then raise exception 'Invalid plot index'; end if;

  -- Always lock profile before plot to prevent deadlocks
  select fish into v_fish
  from public.profiles where id = v_user_id for update;

  select * into v_plot
  from public.village_plots
  where user_id = v_user_id and plot_index = p_plot_index
  for update;

  if not found then raise exception 'Plot not found'; end if;
  if v_plot.level >= 3 then raise exception 'Plot is already at max level'; end if;

  if v_plot.level = 0 then
    if p_building_type not in ('library', 'bakery', 'garden', 'observatory', 'fish_pond') then
      raise exception 'Invalid building type';
    end if;
    v_new_type := p_building_type;
  else
    v_new_type := v_plot.building_type;
  end if;

  -- Production cost curve: Lv 0->1 = 200, Lv 1->2 = 500, Lv 2->3 = 1200 fish
  v_cost := case v_plot.level
    when 0 then 200
    when 1 then 500
    when 2 then 1200
  end;
  if v_fish < v_cost then
    raise exception 'Not enough fish (need %, have %)', v_cost, v_fish;
  end if;

  update public.profiles
  set fish = fish - v_cost
  where id = v_user_id;

  update public.village_plots
  set building_type = v_new_type,
      level = level + 1
  where id = v_plot.id;

  return jsonb_build_object(
    'plot_index', p_plot_index,
    'building_type', v_new_type,
    'level', v_plot.level + 1,
    'fish_spent', v_cost,
    'remaining_fish', v_fish - v_cost
  );
end;
$$;

-- 5. Assign a cat to any built plot
create or replace function public.assign_cat_to_plot(
  p_cat_id uuid,
  p_plot_index integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.village_plots
    where user_id = auth.uid() and plot_index = p_plot_index and level > 0
  ) then
    raise exception 'Can only assign a cat to a built plot';
  end if;

  update public.cats
  set assigned_plot_index = p_plot_index
  where id = p_cat_id and user_id = auth.uid();

  if not found then raise exception 'Cat not found'; end if;
end;
$$;
-- ==========================================
-- PHASE 5 MIGRATION: CAT BREEDS & ADOPTION RPC
-- ==========================================

-- 1. Add breed/coat variety to cats (Mochi defaults to 'cream')
alter table public.cats
  add column if not exists breed text not null default 'cream'
  check (breed in ('cream', 'tuxedo', 'calico', 'ginger', 'russian_blue', 'siamese'));

-- 2. Server-validated cat adoption (max 6 cats, scaling fish cost)
create or replace function public.adopt_cat(
  p_name text,
  p_breed text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_fish integer;
  v_cat_count integer;
  v_cost integer;
  v_new_cat_id uuid;
begin
  if v_user_id is null then raise exception 'Not authenticated'; end if;
  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 24 then
    raise exception 'Cat name must be between 1 and 24 characters';
  end if;
  if p_breed not in ('cream', 'tuxedo', 'calico', 'ginger', 'russian_blue', 'siamese') then
    raise exception 'Invalid cat breed';
  end if;

  -- Lock profile first to prevent race conditions/deadlocks
  select fish into v_fish
  from public.profiles where id = v_user_id for update;

  select count(*) into v_cat_count
  from public.cats where user_id = v_user_id;

  if v_cat_count >= 6 then
    raise exception 'Your village is full (max 6 cats)';
  end if;

  -- Production cost curve by current cat count
  v_cost := case v_cat_count
    when 0 then 0
    when 1 then 350
    when 2 then 750
    when 3 then 1400
    when 4 then 2200
    when 5 then 3500
  end;
  if v_fish < v_cost then
    raise exception 'Not enough fish (need %, have %)', v_cost, v_fish;
  end if;

  update public.profiles
  set fish = fish - v_cost
  where id = v_user_id;

  -- New cats arrive at Plot 1 (Starter Hut) until reassigned
  insert into public.cats (user_id, name, breed, assigned_plot_index)
  values (v_user_id, v_clean_name, p_breed, 1)
  returning id into v_new_cat_id;

  return jsonb_build_object(
    'id', v_new_cat_id,
    'name', v_clean_name,
    'breed', p_breed,
    'assigned_plot_index', 1,
    'fish_spent', v_cost,
    'remaining_fish', v_fish - v_cost
  );
end;
$$;

-- ==========================================
-- V2 FEATURE 1 MIGRATION: LIVING CATS & AFFECTION
-- ==========================================

alter table public.cats
  add column if not exists affection integer not null default 0 check (affection >= 0),
  add column if not exists last_petted_at timestamptz,
  add column if not exists daily_pets_count integer not null default 0 check (daily_pets_count >= 0),
  add column if not exists daily_pets_date date;

create or replace function public.pet_cat(p_cat_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_affection integer;
  v_daily_pets_count integer;
  v_daily_pets_date date;
  v_today date := (now() at time zone 'utc')::date;
  v_now timestamptz := now();
  v_daily_cap constant integer := 5;
  v_current_daily integer;
  v_next_daily integer;
  v_next_affection integer;
  v_gained boolean := false;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select affection, daily_pets_count, daily_pets_date
  into v_affection, v_daily_pets_count, v_daily_pets_date
  from public.cats
  where id = p_cat_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Cat not found';
  end if;

  if v_daily_pets_date is distinct from v_today then
    v_current_daily := 0;
  else
    v_current_daily := coalesce(v_daily_pets_count, 0);
  end if;

  if v_current_daily < v_daily_cap then
    v_next_affection := coalesce(v_affection, 0) + 1;
    v_next_daily := v_current_daily + 1;
    v_gained := true;
  else
    v_next_affection := coalesce(v_affection, 0);
    v_next_daily := v_current_daily;
    v_gained := false;
  end if;

  update public.cats
  set affection = v_next_affection,
      last_petted_at = v_now,
      daily_pets_date = v_today,
      daily_pets_count = v_next_daily
  where id = p_cat_id and user_id = v_user_id;

  return jsonb_build_object(
    'id', p_cat_id,
    'affection', v_next_affection,
    'last_petted_at', v_now,
    'daily_pets_count', v_next_daily,
    'daily_pets_date', v_today,
    'gained', v_gained,
    'daily_cap', v_daily_cap
  );
end;
$$;

revoke all on function public.pet_cat(uuid) from public;
grant execute on function public.pet_cat(uuid) to authenticated;

-- ==========================================
-- V2 FEATURE 2 MIGRATION: STUDY LOG & SESSION NOTES
-- ==========================================

alter table public.study_sessions
  add column if not exists note text check (char_length(note) <= 200);

create or replace function public.update_study_session_note(
  p_session_id uuid,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean text := nullif(btrim(coalesce(p_note, '')), '');
  v_updated_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if v_clean is not null and char_length(v_clean) > 200 then
    raise exception 'Session note must be 200 characters or fewer';
  end if;

  update public.study_sessions
  set note = v_clean
  where id = p_session_id and user_id = v_user_id
  returning id into v_updated_id;

  if not found then
    raise exception 'Study session not found';
  end if;

  return jsonb_build_object(
    'id', v_updated_id,
    'note', v_clean
  );
end;
$$;

revoke all on function public.update_study_session_note(uuid, text) from public;
grant execute on function public.update_study_session_note(uuid, text) to authenticated;

