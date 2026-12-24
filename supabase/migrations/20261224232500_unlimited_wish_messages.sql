alter table public.wishes
  drop constraint if exists wishes_message_check;

alter table public.wishes
  add constraint wishes_message_check
  check (char_length(message) >= 1);
