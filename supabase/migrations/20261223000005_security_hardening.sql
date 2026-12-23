-- WorldChat: security + storage hardening (idempotent).
-- Not applied automatically: run it in Supabase → SQL Editor when you choose to.

-- Pin search_path on the timestamp helper.
alter function public.now_ms() set search_path = '';

-- Functions exposed over RPC are only callable by signed-in users. The helpers used inside
-- row-level security policies stay callable by anon so public reads keep working.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature, p.proname as name
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    if fn.name in ('is_admin', 'is_chat_member', 'is_chat_creator') then
      execute format('revoke execute on function %s from public;', fn.signature);
      execute format('grant execute on function %s to anon, authenticated, service_role;', fn.signature);
    else
      execute format('revoke execute on function %s from public, anon;', fn.signature);
      execute format('grant execute on function %s to authenticated, service_role;', fn.signature);
    end if;
  end loop;
end $$;

-- Storage buckets: media stays public for feed images/videos/audio; identity stays private.
update storage.buckets set public = true where id = 'media';
update storage.buckets set public = false where id = 'identity';

-- Guard upload size (50 MB for media, 15 MB for identity documents) without restricting file types.
update storage.buckets
set file_size_limit = coalesce(file_size_limit, 52428800)
where id = 'media';

update storage.buckets
set file_size_limit = coalesce(file_size_limit, 15728640)
where id = 'identity';
