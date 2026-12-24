alter table public.wishes
  add column if not exists gift_position smallint;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'wishes_gift_position_check'
      and conrelid = 'public.wishes'::regclass
  ) then
    alter table public.wishes
      add constraint wishes_gift_position_check
      check (gift_position is null or gift_position between 0 and 7);
  end if;
end
$$;
