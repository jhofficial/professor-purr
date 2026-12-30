-- ==========================================
-- V1.1 ECONOMY, USERNAMES, PERKS & TREATS MIGRATION (2026-12-28)
-- Idempotent for existing databases.
-- ==========================================

-- 1. Schema updates
alter table public.cats
  add column if not exists fed_until timestamptz;

alter table public.study_sessions
  add column if not exists fish_awarded integer not null default 0;

-- 2. Support optional signup username from auth metadata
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

-- 3. Custom username RPC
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

-- 4. Optional 25-Fish Treat Buff RPC (24h Purring 2x multiplier)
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

-- 5. Start study session (production min duration: 5 minutes)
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

-- 6. Production village plot upgrade curve (max Lv 3: 200 / 500 / 1200 Fish)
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

-- 7. Production cat adoption curve (max 6 cats: 350 / 750 / 1400 / 2200 / 3500 Fish)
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

-- 8. Resume session with staffed Garden pause bonus (each plot counted once)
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

-- 9. Complete study session returning jsonb { xp_awarded, fish_awarded } with staffed perks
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
