-- The security_invoker view profiles_full joins profile_private, so the invoker needs the
-- table privilege; Row Level Security still limits profile_private rows to the owner or an admin.
grant select on public.profile_private to anon;
