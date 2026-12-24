create extension if not exists pgcrypto;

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

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null unique references auth.users(id) on delete cascade,
  teacher_name text not null check (char_length(teacher_name) between 1 and 60),
  invite_code text not null unique check (char_length(invite_code) between 6 and 20),
  created_at timestamptz not null default now()
);

create table if not exists public.event_teacher_view_codes (
  event_id uuid primary key references public.events(id) on delete cascade,
  code text not null unique default public.generate_teacher_view_code()
    check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);

insert into public.event_teacher_view_codes(event_id)
select id from public.events
on conflict (event_id) do nothing;

create table if not exists public.event_members (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  sender text not null check (char_length(sender) between 1 and 40),
  message text not null check (char_length(message) >= 1),
  photo_path text,
  gift_position smallint check (gift_position between 0 and 7),
  gift_x double precision check (gift_x is null or gift_x between -8 and 8),
  gift_z double precision check (gift_z is null or gift_z between -8 and 8),
  gift_stack smallint not null default 0 check (gift_stack between 0 and 12),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists wishes_event_position_idx on public.wishes(event_id, position, created_at);

create or replace function public.is_event_admin(event_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.events
    where id = event_uuid and admin_id = (select auth.uid())
  );
$$;

create or replace function public.is_event_member(event_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_event_admin(event_uuid)
    or exists (
      select 1 from public.event_members
      where event_id = event_uuid and user_id = (select auth.uid())
    );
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

create or replace function public.create_event_for_current_user(teacher_name_input text)
returns table (
  id uuid,
  admin_id uuid,
  teacher_name text,
  invite_code text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  creator_id uuid := auth.uid();
  cleaned_teacher_name text := btrim(teacher_name_input);
  created_event public.events%rowtype;
begin
  if creator_id is null then
    raise exception 'Sign in is required';
  end if;

  if cleaned_teacher_name is null or char_length(cleaned_teacher_name) not between 1 and 60 then
    raise exception 'Teacher name must contain between 1 and 60 characters';
  end if;

  insert into public.events as inserted_event (admin_id, teacher_name, invite_code)
  values (
    creator_id,
    cleaned_teacher_name,
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  )
  returning inserted_event.* into created_event;

  insert into public.event_teacher_view_codes(event_id)
  values (created_event.id);

  return query
  select
    created_event.id,
    created_event.admin_id,
    created_event.teacher_name,
    created_event.invite_code,
    created_event.created_at;
end;
$$;

alter table public.events enable row level security;
alter table public.event_members enable row level security;
alter table public.wishes enable row level security;
alter table public.event_teacher_view_codes enable row level security;

drop policy if exists "Members can read their event" on public.events;
create policy "Members can read their event" on public.events
  for select to authenticated
  using (public.is_event_member(id));

drop policy if exists "Authenticated users can create their own event" on public.events;
create policy "Authenticated users can create their own event" on public.events
  for insert to authenticated
  with check (admin_id = (select auth.uid()));

drop policy if exists "Admins can update their event" on public.events;
create policy "Admins can update their event" on public.events
  for update to authenticated
  using (public.is_event_admin(id))
  with check (public.is_event_admin(id));

drop policy if exists "Admins can read their teacher view code" on public.event_teacher_view_codes;
create policy "Admins can read their teacher view code" on public.event_teacher_view_codes
  for select to authenticated
  using (public.is_event_admin(event_id));

drop policy if exists "Users and admins can read event memberships" on public.event_members;
create policy "Users and admins can read event memberships" on public.event_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_event_admin(event_id));

drop policy if exists "Admins can add event members" on public.event_members;
create policy "Admins can add event members" on public.event_members
  for insert to authenticated
  with check (public.is_event_admin(event_id));

drop policy if exists "Event members can read wishes" on public.wishes;
create policy "Event members can read wishes" on public.wishes
  for select to authenticated
  using (public.is_event_member(event_id));

drop policy if exists "Members can add their own wishes" on public.wishes;
create policy "Members can add their own wishes" on public.wishes
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.is_event_member(event_id)
  );

drop policy if exists "Admins can update wishes" on public.wishes;
create policy "Admins can update wishes" on public.wishes
  for update to authenticated
  using (public.is_event_admin(event_id))
  with check (public.is_event_admin(event_id));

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

drop policy if exists "Admins can delete wishes" on public.wishes;
create policy "Admins can delete wishes" on public.wishes
  for delete to authenticated
  using (public.is_event_admin(event_id));

create or replace function public.join_event_by_code(invite_code_input text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  matched_event uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  select id into matched_event
  from public.events
  where upper(invite_code) = upper(trim(invite_code_input));

  if matched_event is null then
    raise exception 'Invite code not found';
  end if;

  insert into public.event_members(event_id, user_id)
  values (matched_event, auth.uid())
  on conflict (event_id, user_id) do nothing;

  return matched_event;
end;
$$;

create or replace function public.move_event_wish(wish_uuid uuid, target_position integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_uuid uuid;
  old_position integer;
  wish_count integer;
begin
  select event_id, position into event_uuid, old_position
  from public.wishes
  where id = wish_uuid
  for update;

  if event_uuid is null or not public.is_event_admin(event_uuid) then
    raise exception 'Not authorized to reorder this wish';
  end if;

  perform 1 from public.events where id = event_uuid for update;
  select count(*) into wish_count from public.wishes where event_id = event_uuid;

  if target_position < 0 or target_position >= wish_count then
    raise exception 'Invalid target position';
  end if;

  if old_position < target_position then
    update public.wishes
    set position = position - 1
    where event_id = event_uuid and position > old_position and position <= target_position;
  elsif old_position > target_position then
    update public.wishes
    set position = position + 1
    where event_id = event_uuid and position >= target_position and position < old_position;
  end if;

  update public.wishes set position = target_position where id = wish_uuid;
end;
$$;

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

revoke all on function public.is_event_admin(uuid) from public;
grant execute on function public.is_event_admin(uuid) to authenticated;
revoke all on function public.is_event_member(uuid) from public;
grant execute on function public.is_event_member(uuid) to authenticated;
revoke all on function public.move_event_wish_gift(uuid, double precision, double precision, integer) from public;
grant execute on function public.move_event_wish_gift(uuid, double precision, double precision, integer) to authenticated;
revoke all on function public.create_event_for_current_user(text) from public, anon;
grant execute on function public.create_event_for_current_user(text) to authenticated;
revoke all on function public.join_event_by_code(text) from public;
grant execute on function public.join_event_by_code(text) to authenticated;
revoke all on function public.move_event_wish(uuid, integer) from public;
grant execute on function public.move_event_wish(uuid, integer) to authenticated;
revoke all on function public.delete_event_wish(uuid) from public;
grant execute on function public.delete_event_wish(uuid) to authenticated;

grant select, insert, update on public.events to authenticated;
grant select, insert on public.event_members to authenticated;
grant select, insert, update, delete on public.wishes to authenticated;
revoke update on public.wishes from authenticated;
grant update (sender, message, photo_path) on public.wishes to authenticated;
revoke all on table public.event_teacher_view_codes from public, anon, authenticated;
grant select on table public.event_teacher_view_codes to authenticated;

insert into storage.buckets(id, name, public)
values ('birthday-photos', 'birthday-photos', false)
on conflict (id) do nothing;

insert into storage.buckets(id, name, public)
values ('birthday-site', 'birthday-site', true)
on conflict (id) do update set public = true;

drop policy if exists "Event members can view event photos" on storage.objects;
create policy "Event members can view event photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'birthday-photos'
    and public.is_event_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Members can upload photos to their event" on storage.objects;
create policy "Members can upload photos to their event" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'birthday-photos'
    and array_length(storage.foldername(name), 1) >= 2
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.is_event_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Owners or admins can delete event photos" on storage.objects;
create policy "Owners or admins can delete event photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'birthday-photos'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or public.is_event_admin(((storage.foldername(name))[1])::uuid)
    )
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wishes'
  ) then
    alter publication supabase_realtime add table public.wishes;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events'
  ) then
    alter publication supabase_realtime add table public.events;
  end if;
end
$$;
