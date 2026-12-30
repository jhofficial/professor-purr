-- ==========================================
-- V1 HARDENING MIGRATION (2026-12-27)
-- Covers: C1, C2, C3, C9, C16, G0, G6
-- Idempotent for existing databases.
-- ==========================================

-- C3: Prevent concurrent open study sessions per user
create unique index if not exists one_open_session_per_user
  on public.study_sessions(user_id)
  where status in ('active', 'paused');

-- C16: Enforce valid building_type values on village_plots
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'village_plots_building_type_check'
      and conrelid = 'public.village_plots'::regclass
  ) then
    alter table public.village_plots
      add constraint village_plots_building_type_check
      check (building_type in ('empty', 'starter_hut', 'library', 'bakery', 'garden', 'observatory', 'fish_pond'));
  end if;
end;
$$;

-- G0: Fallback username to 'Villager' when email is null (anonymous guests)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(nullif(split_part(new.email, '@', 1), ''), 'Villager'));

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

-- G6: Backfill profile username when a guest links an email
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

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email and new.email is not null)
  execute function public.handle_user_email_updated();

-- C2: Never pause a session that has already reached its target duration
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

-- C2: Never abandon a session that has already reached its target duration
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

-- C1 & C9: Idempotent complete_study_session + same-day streak floor of 1
create or replace function public.complete_study_session(p_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.study_sessions%rowtype;
  v_elapsed_seconds integer;
  v_xp integer;
  v_today date := (now() at time zone 'utc')::date;
  v_last_date date;
begin
  select * into v_session
  from public.study_sessions
  where id = p_session_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Session not found'; end if;
  if v_session.status = 'completed' then return v_session.xp_awarded; end if;
  if v_session.status <> 'active' then raise exception 'Active session not found'; end if;

  v_elapsed_seconds := extract(epoch from (now() - v_session.started_at))::integer
                       - v_session.total_paused_seconds;

  if v_elapsed_seconds < (v_session.target_minutes * 60) - 5 then
    raise exception 'Session has not reached target duration yet';
  end if;

  v_xp := v_session.target_minutes * 10;
  if v_session.deadline_id is not null and exists (
    select 1 from public.deadlines
    where id = v_session.deadline_id and user_id = auth.uid() and completed = false
  ) then
    v_xp := floor(v_xp * 1.2);
  end if;

  update public.study_sessions
  set status = 'completed', ended_at = now(), xp_awarded = v_xp
  where id = p_session_id;

  select last_study_date into v_last_date
  from public.profiles where id = auth.uid() for update;

  update public.profiles
  set total_xp = total_xp + v_xp,
      fish = fish + v_xp,
      streak_count = case
        when v_last_date = v_today then greatest(streak_count, 1)
        when v_last_date = v_today - 1 then streak_count + 1
        else 1
      end,
      last_study_date = v_today
  where id = auth.uid();

  if v_session.cat_id is not null then
    update public.cats
    set xp = xp + v_xp,
        level = 1 + floor((xp + v_xp) / 500)
    where id = v_session.cat_id and user_id = auth.uid();
  end if;

  return v_xp;
end;
$$;
