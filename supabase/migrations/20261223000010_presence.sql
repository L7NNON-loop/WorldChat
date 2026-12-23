-- Presence heartbeat: last_seen is written with the server clock so activity labels stay
-- correct even when a device clock is wrong or the app closes without an offline report.

create or replace function public.touch_presence(p_online boolean default true)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  update public.profiles
     set online = coalesce(p_online, true),
         last_seen = v_now
   where id = v_uid;
  return v_now;
end $$;

revoke all on function public.touch_presence(boolean) from public, anon;
grant execute on function public.touch_presence(boolean) to authenticated;

-- Accounts that closed the app before offline reporting existed must not stay online forever.
update public.profiles
   set online = false
 where online
   and (last_seen is null or last_seen < public.now_ms() - 150000);
