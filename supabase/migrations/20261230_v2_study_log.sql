-- ==========================================
-- V2 FEATURE 2 MIGRATION: STUDY LOG & SESSION NOTES (2026-12-30)
-- Idempotent for existing databases.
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
