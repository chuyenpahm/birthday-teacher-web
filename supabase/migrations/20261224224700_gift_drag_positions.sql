alter table public.wishes
  add column if not exists gift_x double precision,
  add column if not exists gift_z double precision,
  add column if not exists gift_stack smallint not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'wishes_gift_x_check'
      and conrelid = 'public.wishes'::regclass
  ) then
    alter table public.wishes
      add constraint wishes_gift_x_check
      check (gift_x is null or gift_x between -8 and 8);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'wishes_gift_z_check'
      and conrelid = 'public.wishes'::regclass
  ) then
    alter table public.wishes
      add constraint wishes_gift_z_check
      check (gift_z is null or gift_z between -8 and 8);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'wishes_gift_stack_check'
      and conrelid = 'public.wishes'::regclass
  ) then
    alter table public.wishes
      add constraint wishes_gift_stack_check
      check (gift_stack between 0 and 12);
  end if;
end
$$;

create or replace function public.move_event_wish_gift(
  wish_uuid uuid,
  x_input double precision,
  z_input double precision,
  stack_input integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_uuid uuid;
begin
  if x_input is null or x_input not between -8 and 8
    or z_input is null or z_input not between -8 and 8
    or stack_input is null or stack_input not between 0 and 12 then
    raise exception 'Gift placement is outside the allowed area';
  end if;

  select event_id into event_uuid
  from public.wishes
  where id = wish_uuid
  for update;

  if event_uuid is null or not public.is_event_member(event_uuid) then
    raise exception 'Not authorized to move this gift';
  end if;

  update public.wishes
  set gift_x = x_input,
      gift_z = z_input,
      gift_stack = stack_input
  where id = wish_uuid;
end;
$$;

revoke all on function public.move_event_wish_gift(uuid, double precision, double precision, integer) from public;
grant execute on function public.move_event_wish_gift(uuid, double precision, double precision, integer) to authenticated;
