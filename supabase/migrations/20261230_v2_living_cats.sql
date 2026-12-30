-- ==========================================
-- V2 FEATURE 1 MIGRATION: LIVING CATS & AFFECTION (2026-12-30)
-- Idempotent for existing databases.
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
