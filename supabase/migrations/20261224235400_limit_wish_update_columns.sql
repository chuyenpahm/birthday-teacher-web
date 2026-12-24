revoke update on public.wishes from authenticated;
grant update (sender, message, photo_path) on public.wishes to authenticated;
