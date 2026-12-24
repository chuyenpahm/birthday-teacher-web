drop policy if exists "Authors can update their own wishes" on public.wishes;
create policy "Authors can update their own wishes" on public.wishes
  for update to authenticated
  using (
    author_id = (select auth.uid())
    and public.is_event_member(event_id)
  )
  with check (
    author_id = (select auth.uid())
    and public.is_event_member(event_id)
  );

create or replace function public.delete_event_wish(wish_uuid uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_uuid uuid;
  author_uuid uuid;
  photo_to_delete text;
begin
  select event_id, author_id into event_uuid, author_uuid
  from public.wishes
  where id = wish_uuid;

  if event_uuid is null
    or (
      not public.is_event_admin(event_uuid)
      and (
        author_uuid is distinct from auth.uid()
        or not public.is_event_member(event_uuid)
      )
    ) then
    raise exception 'Not authorized to delete this wish';
  end if;

  perform 1 from public.events where id = event_uuid for update;
  delete from public.wishes
  where id = wish_uuid
  returning photo_path into photo_to_delete;

  with ranked as (
    select id, row_number() over (order by position, created_at, id) - 1 as new_position
    from public.wishes
    where event_id = event_uuid
  )
  update public.wishes as wish
  set position = ranked.new_position
  from ranked
  where wish.id = ranked.id;

  return photo_to_delete;
end;
$$;
