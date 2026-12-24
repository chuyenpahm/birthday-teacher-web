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
  author_uuid uuid;
begin
  if x_input is null or x_input not between -8 and 8
    or z_input is null or z_input not between -8 and 8
    or stack_input is null or stack_input not between 0 and 12 then
    raise exception 'Gift placement is outside the allowed area';
  end if;

  select event_id, author_id into event_uuid, author_uuid
  from public.wishes
  where id = wish_uuid
  for update;

  if event_uuid is null
    or author_uuid is distinct from auth.uid()
    or not public.is_event_member(event_uuid) then
    raise exception 'Not authorized to move this gift';
  end if;

  update public.wishes
  set gift_x = x_input,
      gift_z = z_input,
      gift_stack = stack_input
  where id = wish_uuid;
end;
$$;
