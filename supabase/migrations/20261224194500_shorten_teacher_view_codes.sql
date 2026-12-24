create or replace function public.generate_teacher_view_code()
returns text
language sql
volatile
set search_path = public, pg_temp
as $$
  select string_agg(
    substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(random_bytes.bytes, sequence.index) % 32 + 1, 1),
    '' order by sequence.index
  )
  from generate_series(0, 7) as sequence(index)
  cross join lateral (select uuid_send(gen_random_uuid()) as bytes) as random_bytes;
$$;

alter table public.event_teacher_view_codes
  alter column code set default public.generate_teacher_view_code();

update public.event_teacher_view_codes
set code = public.generate_teacher_view_code();

alter table public.event_teacher_view_codes
  add constraint event_teacher_view_codes_code_format_check
  check (code ~ '^[A-HJ-NP-Z2-9]{8}$');
