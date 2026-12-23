-- Fixes writes that PostgREST rejected with 42501 permission denied.
-- PostgREST upserts rewrite every column in the payload, but the app's signed-in role only
-- holds column-level UPDATE grants on the columns that may really change. These SECURITY
-- DEFINER functions do the validated write instead of widening table privileges.

-- Records or changes one vote on a chat poll. Only chat members may vote and the option
-- id must exist in the poll stored on that message.
create or replace function public.vote_poll(p_chat text, p_message text, p_option text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_poll jsonb;
  v_option text := nullif(trim(coalesce(p_option, '')), '');
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.is_chat_member(p_chat) then
    raise exception 'not a chat member' using errcode = '42501';
  end if;
  if v_option is null or char_length(v_option) > 40 then
    raise exception 'invalid option' using errcode = '22023';
  end if;

  select m.poll into v_poll
  from public.messages m
  where m.id = p_message and m.chat_id = p_chat and m.kind = 'poll';
  if v_poll is null then
    raise exception 'poll not found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1
    from jsonb_array_elements(coalesce(v_poll -> 'options', '[]'::jsonb)) as opt
    where opt ->> 'id' = v_option
  ) then
    raise exception 'invalid option' using errcode = '22023';
  end if;

  insert into public.poll_votes (chat_id, message_id, user_id, option_id)
  values (p_chat, p_message, v_uid, v_option)
  on conflict (chat_id, message_id, user_id) do update set option_id = excluded.option_id;

  return v_option;
end;
$$;

revoke all on function public.vote_poll(text, text, text) from public, anon;
grant execute on function public.vote_poll(text, text, text) to authenticated, service_role;

-- Saves (or refreshes) this device's Web Push subscription for the signed-in account.
-- A browser's subscription id is derived from its endpoint, so a row can only be reassigned
-- to another account when the endpoint is the same device.
create or replace function public.save_push_subscription(
  p_id text,
  p_endpoint text,
  p_p256dh text,
  p_auth_key text,
  p_user_agent text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id text := trim(coalesce(p_id, ''));
  v_endpoint text := trim(coalesce(p_endpoint, ''));
  v_p256dh text := trim(coalesce(p_p256dh, ''));
  v_auth_key text := trim(coalesce(p_auth_key, ''));
  v_ua text := left(trim(coalesce(p_user_agent, '')), 160);
  v_owner uuid;
  v_owner_endpoint text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if v_id !~ '^[a-f0-9]{16,64}$'
    or v_endpoint not like 'https://%'
    or char_length(v_endpoint) > 1024
    or char_length(v_p256dh) < 20
    or char_length(v_p256dh) > 200
    or char_length(v_auth_key) < 8
    or char_length(v_auth_key) > 100 then
    raise exception 'invalid subscription' using errcode = '22023';
  end if;

  select s.uid, s.endpoint into v_owner, v_owner_endpoint
  from public.push_subscriptions s
  where s.id = v_id;
  if v_owner is not null and v_owner <> v_uid and v_owner_endpoint <> v_endpoint then
    raise exception 'subscription belongs to another account' using errcode = '42501';
  end if;

  insert into public.push_subscriptions (id, uid, endpoint, p256dh, auth_key, created_at, user_agent)
  values (v_id, v_uid, v_endpoint, v_p256dh, v_auth_key, public.now_ms(), v_ua)
  on conflict (id) do update
    set uid = v_uid,
        endpoint = v_endpoint,
        p256dh = v_p256dh,
        auth_key = v_auth_key,
        created_at = public.now_ms(),
        user_agent = v_ua;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text) to authenticated, service_role;
