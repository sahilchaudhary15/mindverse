-- 014: users can delete their own account. Removes the auth user; profile and
-- personal data cascade, authored content links are set to null by existing FKs.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = uid and role = 'admin') then
    raise exception 'Admins must be demoted before deleting their account' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
