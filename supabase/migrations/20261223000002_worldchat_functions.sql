-- WorldChat: functions, triggers, RLS, grants, storage and realtime

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select pp.is_admin from public.profile_private pp where pp.user_id = auth.uid()), false);
$$;

create or replace function public.is_chat_member(p_chat text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_members m where m.chat_id = p_chat and m.user_id = auth.uid());
$$;

create or replace function public.is_chat_creator(p_chat text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chats c where c.id = p_chat and c.created_by = auth.uid());
$$;

create or replace view public.profiles_full with (security_invoker = true) as
  select p.id, p.name, p.username, p.username_key, p.avatar, p.cover, p.avatar_updated_at, p.cover_updated_at,
         p.bio, p.links, p.country, p.city, p.category, p.account_type, p.private, p.verified, p.verified_until,
         p.verified_plan, p.bonus_followers, p.medals, p.invited_by, p.onboarded, p.onboarding_step, p.online,
         p.last_seen, p.created_at,
         pp.email, pp.suspended, pp.suspended_reason, pp.suspended_at
  from public.profiles p left join public.profile_private pp on pp.user_id = p.id;

/* ---------------- Auth trigger ---------------- */

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, country, onboarded, onboarding_step, created_at)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), 'Moçambique', false, 0, public.now_ms())
  on conflict (id) do nothing;
  insert into public.profile_private (user_id, email, is_admin)
  values (
    new.id,
    lower(new.email),
    lower(coalesce(new.email, '')) in ('reenoichikawa@gmail.com', 'admin@worldchat.co.mz', 'worldchat@worldchat.co.mz', 'admin@ecochat.co.mz', 'ecochat@ecochat.co.mz')
  )
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

/* ---------------- Counter and chat triggers ---------------- */

create or replace function public.on_post_like_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.posts set like_count = greatest(0, like_count - 1) where id = old.post_id;
    return old;
  end if;
  return null;
end $$;
drop trigger if exists post_likes_counter on public.post_likes;
create trigger post_likes_counter after insert or delete on public.post_likes for each row execute function public.on_post_like_change();

create or replace function public.on_post_view_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts set view_count = view_count + 1 where id = new.post_id;
  return new;
end $$;
drop trigger if exists post_views_counter on public.post_views;
create trigger post_views_counter after insert on public.post_views for each row execute function public.on_post_view_insert();

create or replace function public.on_comment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set comment_count = comment_count + 1 where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.posts set comment_count = greatest(0, comment_count - 1) where id = old.post_id;
    return old;
  end if;
  return null;
end $$;
drop trigger if exists comments_counter on public.comments;
create trigger comments_counter after insert or delete on public.comments for each row execute function public.on_comment_change();

create or replace function public.on_message_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare preview text;
begin
  preview := case new.kind
    when 'image' then left(case when btrim(coalesce(new.text, '')) <> '' then 'Foto · ' || btrim(new.text) else 'Foto' end, 80)
    when 'audio' then 'Mensagem de voz'
    when 'document' then left('Documento · ' || coalesce(new.file_name, 'ficheiro'), 80)
    when 'poll' then left('Sondagem · ' || coalesce(new.poll ->> 'question', ''), 80)
    else left(btrim(coalesce(new.text, '')), 80)
  end;
  update public.chats set last_message = preview, last_message_kind = new.kind, updated_at = new.created_at, last_sender = new.uid where id = new.chat_id;
  delete from public.chat_activity where chat_id = new.chat_id and user_id = new.uid;
  return new;
end $$;
drop trigger if exists messages_chat_preview on public.messages;
create trigger messages_chat_preview after insert on public.messages for each row execute function public.on_message_insert();

/* ---------------- Wallet helpers ---------------- */

create or replace function public.wallet_available(p_uid uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  with earned as (
    select coalesce(sum(case when (p.view_count + coalesce(p.bonus_views, 0)) >= 50 then 10 else 0 end), 0)::numeric as total
    from public.posts p where p.uid = p_uid
  ), comm as (
    select coalesce(sum(amount), 0)::numeric as total from public.commissions where uid = p_uid
  ), wd as (
    select coalesce(sum(amount), 0)::numeric as total from public.withdrawals where uid = p_uid and status <> 'rejected'
  ), sp as (
    select coalesce(sum(amount), 0)::numeric as total from public.spends where uid = p_uid
  )
  select greatest(0, (select total from earned) + (select total from comm) - (select total from wd) - (select total from sp));
$$;

create or replace function public.purchase_verification_wallet() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
  v_expires bigint;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if public.wallet_available(v_uid) < 109 then raise exception 'Saldo insuficiente na carteira.'; end if;
  v_expires := v_now + 30 * 86400000;
  insert into public.spends (id, uid, amount, label, created_at)
    values (gen_random_uuid()::text, v_uid, 109, 'Verificação WorldChat', v_now);
  update public.profiles
    set verified = true, verified_until = v_expires,
        verified_plan = jsonb_build_object('startedAt', v_now, 'expiresAt', v_expires, 'priceMt', 109)
    where id = v_uid;
  return jsonb_build_object('status', 'active', 'expiresAt', v_expires);
end $$;

create or replace function public.boost_post_wallet(p_post_id text, p_budget_usd numeric, p_sponsor text, p_location text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
  v_post record;
  v_usd numeric;
  v_amount numeric;
  v_days integer;
  v_existing jsonb;
  v_extending boolean;
  v_started bigint;
  v_expires bigint;
  v_ad jsonb;
  v_order jsonb;
  v_location text := nullif(btrim(coalesce(p_location, '')), '');
  v_sponsor text := coalesce(nullif(btrim(coalesce(p_sponsor, '')), ''), 'Anunciante');
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  select uid, ad into v_post from public.posts where id = p_post_id for update;
  if not found then raise exception 'Publicação não encontrada.'; end if;
  if v_post.uid <> v_uid then raise exception 'Só pode destacar publicações suas.' using errcode = '42501'; end if;
  v_usd := least(200, greatest(1, coalesce(p_budget_usd, 1)));
  v_amount := round(v_usd * 64);
  v_days := least(30, greatest(1, ceil(v_usd)))::integer;
  if public.wallet_available(v_uid) < v_amount then raise exception 'Saldo insuficiente na carteira.'; end if;
  v_existing := v_post.ad;
  v_extending := coalesce((v_existing ->> 'expiresAt')::bigint, 0) > v_now;
  v_started := case when v_extending then (v_existing ->> 'startedAt')::bigint else v_now end;
  v_expires := (case when v_extending then (v_existing ->> 'expiresAt')::bigint else v_now end) + v_days * 86400000;
  v_ad := jsonb_build_object('sponsor', v_sponsor, 'advertiserUid', v_uid::text, 'budgetUsd', v_usd, 'amountMt', v_amount, 'startedAt', v_started, 'expiresAt', v_expires)
    || case when v_location is not null then jsonb_build_object('location', left(v_location, 60)) else '{}'::jsonb end;
  update public.posts set ad = v_ad where id = p_post_id;
  insert into public.spends (id, uid, amount, label, created_at)
    values (gen_random_uuid()::text, v_uid, v_amount, 'Destaque de publicação · ' || v_days || case when v_days = 1 then ' dia' else ' dias' end, v_now);
  v_order := jsonb_build_object(
    'id', gen_random_uuid()::text, 'uid', v_uid, 'postId', p_post_id, 'sponsor', v_sponsor,
    'budgetUsd', v_usd, 'amountMt', v_amount, 'days', v_days, 'method', 'wallet', 'status', 'active',
    'createdAt', v_now, 'startedAt', v_started, 'expiresAt', v_expires
  ) || case when v_location is not null then jsonb_build_object('location', left(v_location, 60)) else '{}'::jsonb end;
  insert into public.ad_orders (id, uid, post_id, sponsor, location, budget_usd, amount_mt, days, method, status, created_at, started_at, expires_at)
    values (v_order ->> 'id', v_uid, p_post_id, v_sponsor, left(v_location, 60), v_usd, v_amount, v_days, 'wallet', 'active', v_now, v_started, v_expires);
  return v_order;
end $$;

/* ---------------- Profile / programme RPCs ---------------- */

create or replace function public.complete_onboarding() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_inviter uuid;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  update public.profiles set onboarded = true, onboarding_step = 5 where id = v_uid;
  select invited_by into v_inviter from public.profiles where id = v_uid;
  if v_inviter is not null and v_inviter <> v_uid then
    insert into public.commissions (id, uid, amount, label, created_at)
      values ('ref_' || v_uid::text, v_inviter, 5, 'Bónus de convite', public.now_ms())
      on conflict (id) do nothing;
  end if;
end $$;

create or replace function public.request_creator_monetization(p_followers integer, p_posts integer, p_views integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  insert into public.creator_requests (user_id, status, followers, posts, views, created_at)
    values (v_uid, 'pending', greatest(0, coalesce(p_followers, 0)), greatest(0, coalesce(p_posts, 0)), greatest(0, coalesce(p_views, 0)), public.now_ms())
    on conflict (user_id) do update set status = 'pending', followers = excluded.followers, posts = excluded.posts, views = excluded.views, created_at = excluded.created_at;
end $$;

create or replace function public.submit_identity_check(p_document_url text, p_portrait_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if coalesce(p_document_url, '') = '' or coalesce(p_portrait_url, '') = '' then raise exception 'Envie o documento e o retrato.'; end if;
  insert into public.identity_checks (user_id, document_url, portrait_url, status, created_at, review_due_at)
    values (v_uid, p_document_url, p_portrait_url, 'pending', v_now, v_now + 5 * 3600000)
    on conflict (user_id) do update set document_url = excluded.document_url, portrait_url = excluded.portrait_url, status = 'pending',
      outcome = null, message = null, created_at = excluded.created_at, review_due_at = excluded.review_due_at, decided_at = null, reviewed_by = null;
end $$;

/* ---------------- Chat RPCs ---------------- */

create or replace function public.open_dm(p_other uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id text;
  v_now bigint := public.now_ms();
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if p_other is null or p_other = v_uid then raise exception 'Conversa inválida.'; end if;
  select c.id into v_id
    from public.chats c
    join public.chat_members m1 on m1.chat_id = c.id and m1.user_id = v_uid
    join public.chat_members m2 on m2.chat_id = c.id and m2.user_id = p_other
    where c.type = 'dm'
    limit 1;
  if v_id is not null then return v_id; end if;
  v_id := 'dm_' || least(v_uid::text, p_other::text) || '_' || greatest(v_uid::text, p_other::text);
  insert into public.chats (id, type, created_by, created_at, updated_at, last_message)
    values (v_id, 'dm', v_uid, v_now, v_now, '') on conflict (id) do nothing;
  insert into public.chat_members (chat_id, user_id, joined_at)
    values (v_id, v_uid, v_now), (v_id, p_other, v_now) on conflict do nothing;
  return v_id;
end $$;

create or replace function public.create_group(p_id text, p_name text, p_description text, p_photo text, p_members uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
  v_name text := left(btrim(coalesce(p_name, '')), 60);
  v_member uuid;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if v_name = '' then raise exception 'Dê um nome ao grupo.'; end if;
  insert into public.chats (id, type, name, photo, description, created_by, created_at, updated_at, last_message)
    values (p_id, 'group', v_name, coalesce(p_photo, ''), left(coalesce(p_description, ''), 300), v_uid, v_now, v_now, 'Grupo criado');
  insert into public.chat_members (chat_id, user_id, is_admin, joined_at)
    values (p_id, v_uid, true, v_now) on conflict do nothing;
  foreach v_member in array coalesce(p_members, array[]::uuid[]) loop
    if v_member is not null and v_member <> v_uid then
      insert into public.chat_members (chat_id, user_id, joined_at) values (p_id, v_member, v_now) on conflict do nothing;
    end if;
  end loop;
  return p_id;
end $$;

create or replace function public.add_group_system_message(p_chat text, p_uid uuid, p_event text, p_via text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_username text;
  v_who text;
  v_text text;
  v_id text := gen_random_uuid()::text;
  v_now bigint := public.now_ms();
begin
  select username into v_username from public.profiles where id = p_uid;
  v_who := case when coalesce(btrim(v_username), '') <> '' then '@' || btrim(v_username) else 'Um membro' end;
  v_text := case
    when p_event = 'join' and p_via = 'link' then v_who || ' entrou no grupo através de ligação.'
    when p_event = 'join' then v_who || ' entrou no grupo.'
    else v_who || ' saiu do grupo.'
  end;
  insert into public.messages (id, chat_id, uid, text, kind, system_event, created_at)
    values (v_id, p_chat, p_uid, v_text, 'system', p_event, v_now);
end $$;

create or replace function public.join_group(p_chat text, p_via text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_type text;
  v_now bigint := public.now_ms();
  v_inserted integer;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  select type into v_type from public.chats where id = p_chat;
  if not found then raise exception 'Este grupo já não existe.'; end if;
  if v_type <> 'group' then raise exception 'Este link não pertence a um grupo.'; end if;
  insert into public.chat_members (chat_id, user_id, joined_at, read_at)
    values (p_chat, v_uid, v_now, v_now) on conflict (chat_id, user_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted > 0 then
    perform public.add_group_system_message(p_chat, v_uid, 'join', coalesce(p_via, 'link'));
    return true;
  end if;
  return false;
end $$;

create or replace function public.leave_group(p_chat text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_creator uuid;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  select created_by into v_creator from public.chats where id = p_chat;
  if not found then return; end if;
  if v_creator = v_uid then raise exception 'O administrador não pode sair. Elimine o grupo ou transfira a administração.'; end if;
  delete from public.chat_members where chat_id = p_chat and user_id = v_uid;
  perform public.add_group_system_message(p_chat, v_uid, 'leave', 'link');
end $$;

create or replace function public.set_message_reaction(p_chat text, p_message text, p_emoji text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_chat_member(p_chat) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_emoji is null or p_emoji = '' then
    update public.messages set reactions = coalesce(reactions, '{}'::jsonb) - v_uid::text where id = p_message and chat_id = p_chat;
  else
    update public.messages set reactions = coalesce(reactions, '{}'::jsonb) || jsonb_build_object(v_uid::text, left(p_emoji, 24)) where id = p_message and chat_id = p_chat;
  end if;
end $$;

create or replace function public.mark_chat_read(p_chat text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  update public.chat_members set read_at = public.now_ms() where chat_id = p_chat and user_id = v_uid;
  update public.notifications set read = true where user_id = v_uid and type = 'message' and chat_id = p_chat and read = false;
end $$;

create or replace function public.mark_chat_delivered(p_chat text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  update public.chat_members set delivered_at = public.now_ms() where chat_id = p_chat and user_id = v_uid;
end $$;

create or replace function public.set_chat_activity(p_chat text, p_typing boolean, p_recording boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
begin
  if v_uid is null or not public.is_chat_member(p_chat) then return; end if;
  insert into public.chat_activity (chat_id, user_id, typing_at, recording_at)
    values (p_chat, v_uid, case when p_typing then v_now end, case when p_recording then v_now end)
    on conflict (chat_id, user_id) do update set
      typing_at = case when p_typing then v_now else public.chat_activity.typing_at end,
      recording_at = case when p_recording then v_now else public.chat_activity.recording_at end;
end $$;

create or replace function public.set_typing(p_chat text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_chat_member(p_chat) then return; end if;
  if p_on then
    insert into public.chat_activity (chat_id, user_id, typing_at) values (p_chat, v_uid, public.now_ms())
      on conflict (chat_id, user_id) do update set typing_at = public.now_ms();
  else
    update public.chat_activity set typing_at = null where chat_id = p_chat and user_id = v_uid and recording_at is null;
    delete from public.chat_activity where chat_id = p_chat and user_id = v_uid and typing_at is null and recording_at is null;
  end if;
end $$;

create or replace function public.set_recording(p_chat text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_chat_member(p_chat) then return; end if;
  if p_on then
    insert into public.chat_activity (chat_id, user_id, recording_at) values (p_chat, v_uid, public.now_ms())
      on conflict (chat_id, user_id) do update set recording_at = public.now_ms();
  else
    update public.chat_activity set recording_at = null where chat_id = p_chat and user_id = v_uid and typing_at is null;
    delete from public.chat_activity where chat_id = p_chat and user_id = v_uid and typing_at is null and recording_at is null;
  end if;
end $$;

create or replace function public.accept_friend_request(p_from uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now bigint := public.now_ms();
begin
  if v_uid is null or p_from is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  delete from public.friend_requests where from_id = p_from and to_id = v_uid;
  insert into public.friends (user_id, friend_id, since) values (v_uid, p_from, v_now), (p_from, v_uid, v_now)
    on conflict do nothing;
end $$;

create or replace function public.remove_friend(p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or p_other is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  delete from public.friends where (user_id = v_uid and friend_id = p_other) or (user_id = p_other and friend_id = v_uid);
end $$;

/* ---------------- Admin RPCs ---------------- */

create or replace function public.admin_grant_bonus(p_uid uuid, p_amount numeric, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.commissions (id, uid, amount, label, created_at)
    values (gen_random_uuid()::text, p_uid, greatest(1, round(coalesce(p_amount, 1))), coalesce(nullif(btrim(coalesce(p_label, '')), ''), 'Bónus da administração'), public.now_ms());
end $$;

create or replace function public.admin_update_user(p_uid uuid, p_verified boolean, p_bonus_followers integer, p_medals jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set
    verified = coalesce(p_verified, verified),
    verified_until = case when p_verified is not null then null else verified_until end,
    verified_plan = case when p_verified is false then null else verified_plan end,
    bonus_followers = coalesce(p_bonus_followers, bonus_followers),
    medals = coalesce(p_medals, medals)
  where id = p_uid;
end $$;

create or replace function public.admin_boost_post(p_post_id text, p_bonus_views integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.posts set bonus_views = p_bonus_views where id = p_post_id;
end $$;

create or replace function public.admin_set_suspended(p_uid uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profile_private set suspended = true,
    suspended_reason = coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Incumprimento dos termos da WorldChat.'),
    suspended_at = public.now_ms()
  where user_id = p_uid;
end $$;

create or replace function public.admin_clear_suspension(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profile_private set suspended = false, suspended_reason = null, suspended_at = null where user_id = p_uid;
end $$;

create or replace function public.admin_approve_verification(p_order_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  v_now bigint := public.now_ms();
  v_expires bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into o from public.verification_orders where id = p_order_id for update;
  if not found then raise exception 'Encomenda não encontrada.'; end if;
  v_expires := v_now + 30 * 86400000;
  update public.verification_orders set status = 'active', started_at = v_now, expires_at = v_expires, processed_at = v_now where id = p_order_id;
  update public.profiles set verified = true, verified_until = v_expires,
    verified_plan = jsonb_build_object('startedAt', v_now, 'expiresAt', v_expires, 'priceMt', o.amount_mt)
  where id = o.uid;
end $$;

create or replace function public.admin_approve_ad(p_order_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  v_now bigint := public.now_ms();
  v_existing jsonb;
  v_extending boolean;
  v_started bigint;
  v_expires bigint;
  v_ad jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into o from public.ad_orders where id = p_order_id for update;
  if not found then raise exception 'Encomenda não encontrada.'; end if;
  select ad into v_existing from public.posts where id = o.post_id for update;
  v_extending := coalesce((v_existing ->> 'expiresAt')::bigint, 0) > v_now;
  v_started := case when v_extending then (v_existing ->> 'startedAt')::bigint else v_now end;
  v_expires := (case when v_extending then (v_existing ->> 'expiresAt')::bigint else v_now end) + greatest(1, coalesce(o.days, 1)) * 86400000;
  v_ad := jsonb_build_object('sponsor', coalesce(o.sponsor, 'Anunciante'), 'advertiserUid', o.uid::text, 'budgetUsd', o.budget_usd, 'amountMt', o.amount_mt, 'startedAt', v_started, 'expiresAt', v_expires)
    || case when coalesce(btrim(coalesce(o.location, '')), '') <> '' then jsonb_build_object('location', o.location) else '{}'::jsonb end;
  update public.posts set ad = v_ad where id = o.post_id;
  update public.ad_orders set status = 'active', started_at = v_started, expires_at = v_expires, processed_at = v_now where id = p_order_id;
end $$;

create or replace function public.admin_set_creator_request(p_uid uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('pending', 'approved', 'rejected') then raise exception 'Estado inválido.'; end if;
  update public.creator_requests set status = p_status where user_id = p_uid;
end $$;

create or replace function public.admin_decide_identity_check(p_uid uuid, p_approve boolean, p_message text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := auth.uid();
  v_now bigint := public.now_ms();
  v_suspended boolean;
  v_note text := left(btrim(coalesce(p_message, '')), 400);
  v_outcome text;
  v_message text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select suspended into v_suspended from public.profile_private where user_id = p_uid;
  if p_approve then
    v_outcome := case when coalesce(v_suspended, false) then 'unbanned' else 'activated' end;
    v_message := coalesce(nullif(v_note, ''),
      case when coalesce(v_suspended, false)
        then 'Revisão concluída: desbanimos a sua conta. A identidade foi confirmada e o emblema de verificação está ativo.'
        else 'Revisão concluída: conta ativada. A identidade foi confirmada e o emblema de verificação está ativo.' end);
    update public.profiles set verified = true, verified_until = null, verified_plan = null where id = p_uid;
    update public.profile_private set suspended = false, suspended_reason = null, suspended_at = null where user_id = p_uid;
    update public.identity_checks set status = 'approved', outcome = v_outcome, message = v_message, decided_at = v_now, reviewed_by = v_admin where user_id = p_uid;
  else
    v_outcome := 'rejected';
    v_message := coalesce(nullif(v_note, ''), 'Não foi possível confirmar os documentos. Envie novamente fotografias nítidas do documento e do retrato.');
    update public.identity_checks set status = 'rejected', outcome = 'rejected', message = v_message, decided_at = v_now, reviewed_by = v_admin where user_id = p_uid;
  end if;
  insert into public.notifications (id, user_id, type, actor_uid, text, created_at)
    values (gen_random_uuid()::text, p_uid, 'system', coalesce(v_admin, p_uid), v_message, v_now);
  return jsonb_build_object('outcome', v_outcome, 'message', v_message);
end $$;

/* ---------------- Grants & Row Level Security ---------------- */

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (name, username, username_key, avatar, cover, avatar_updated_at, cover_updated_at, bio, links, country, city, category, account_type, private, onboarded, onboarding_step, online, last_seen) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to anon, authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

alter table public.profile_private enable row level security;
revoke all on public.profile_private from anon, authenticated;
grant select on public.profile_private to authenticated;
create policy profile_private_select on public.profile_private for select to authenticated using (user_id = auth.uid() or public.is_admin());

revoke all on public.profiles_full from anon, authenticated;
grant select on public.profiles_full to anon, authenticated;

alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;
grant insert (id, uid, type, media_url, caption, category, location, music, text_style, media_filter, balance, stats, created_at, view_count, like_count, comment_count) on public.posts to authenticated;
grant delete on public.posts to authenticated;
create policy posts_select on public.posts for select to anon, authenticated using (true);
create policy posts_insert on public.posts for insert to authenticated with check (uid = auth.uid() and ad is null and bonus_views is null and push_sent_at is null);
create policy posts_delete on public.posts for delete to authenticated using (uid = auth.uid() or public.is_admin());

alter table public.post_likes enable row level security;
revoke all on public.post_likes from anon, authenticated;
grant select on public.post_likes to anon, authenticated;
grant insert (post_id, uid, value, created_at) on public.post_likes to authenticated;
grant update (value) on public.post_likes to authenticated;
grant delete on public.post_likes to authenticated;
create policy post_likes_select on public.post_likes for select to anon, authenticated using (true);
create policy post_likes_insert on public.post_likes for insert to authenticated with check (uid = auth.uid());
create policy post_likes_update on public.post_likes for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());
create policy post_likes_delete on public.post_likes for delete to authenticated using (uid = auth.uid());

alter table public.post_views enable row level security;
revoke all on public.post_views from anon, authenticated;
grant select on public.post_views to authenticated;
grant insert (post_id, uid, created_at) on public.post_views to authenticated;
create policy post_views_select on public.post_views for select to authenticated using (true);
create policy post_views_insert on public.post_views for insert to authenticated with check (uid = auth.uid());

alter table public.comments enable row level security;
revoke all on public.comments from anon, authenticated;
grant select on public.comments to anon, authenticated;
grant insert (id, post_id, uid, text, gif, reply_to, reply_to_uid, created_at) on public.comments to authenticated;
grant delete on public.comments to authenticated;
create policy comments_select on public.comments for select to anon, authenticated using (true);
create policy comments_insert on public.comments for insert to authenticated with check (uid = auth.uid());
create policy comments_delete on public.comments for delete to authenticated using (
  uid = auth.uid() or public.is_admin() or exists (select 1 from public.posts p where p.id = comments.post_id and p.uid = auth.uid())
);

alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon, authenticated;
grant select on public.comment_likes to anon, authenticated;
grant insert (post_id, comment_id, uid, created_at) on public.comment_likes to authenticated;
grant delete on public.comment_likes to authenticated;
create policy comment_likes_select on public.comment_likes for select to anon, authenticated using (true);
create policy comment_likes_insert on public.comment_likes for insert to authenticated with check (uid = auth.uid());
create policy comment_likes_delete on public.comment_likes for delete to authenticated using (uid = auth.uid());

alter table public.saves enable row level security;
revoke all on public.saves from anon, authenticated;
grant select, delete on public.saves to authenticated;
grant insert (user_id, post_id, created_at) on public.saves to authenticated;
create policy saves_select on public.saves for select to authenticated using (user_id = auth.uid());
create policy saves_insert on public.saves for insert to authenticated with check (user_id = auth.uid());
create policy saves_delete on public.saves for delete to authenticated using (user_id = auth.uid());

alter table public.stories enable row level security;
revoke all on public.stories from anon, authenticated;
grant select on public.stories to anon, authenticated;
grant insert (id, uid, type, media_url, caption, music, media_filter, created_at, expires_at) on public.stories to authenticated;
grant delete on public.stories to authenticated;
create policy stories_select on public.stories for select to anon, authenticated using (true);
create policy stories_insert on public.stories for insert to authenticated with check (uid = auth.uid() and push_sent_at is null);
create policy stories_delete on public.stories for delete to authenticated using (uid = auth.uid() or public.is_admin());

alter table public.story_views enable row level security;
revoke all on public.story_views from anon, authenticated;
grant select, update on public.story_views to authenticated;
grant insert (story_id, user_id, viewed_at) on public.story_views to authenticated;
create policy story_views_select on public.story_views for select to authenticated using (true);
create policy story_views_insert on public.story_views for insert to authenticated with check (user_id = auth.uid());
create policy story_views_update on public.story_views for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.profile_photos enable row level security;
revoke all on public.profile_photos from anon, authenticated;
grant select on public.profile_photos to anon, authenticated;
grant insert (id, user_id, url, kind, created_at) on public.profile_photos to authenticated;
grant delete on public.profile_photos to authenticated;
create policy profile_photos_select on public.profile_photos for select to anon, authenticated using (true);
create policy profile_photos_insert on public.profile_photos for insert to authenticated with check (user_id = auth.uid());
create policy profile_photos_delete on public.profile_photos for delete to authenticated using (user_id = auth.uid());

alter table public.photo_likes enable row level security;
revoke all on public.photo_likes from anon, authenticated;
grant select on public.photo_likes to anon, authenticated;
grant insert (photo_id, user_id, created_at) on public.photo_likes to authenticated;
grant delete on public.photo_likes to authenticated;
create policy photo_likes_select on public.photo_likes for select to anon, authenticated using (true);
create policy photo_likes_insert on public.photo_likes for insert to authenticated with check (user_id = auth.uid());
create policy photo_likes_delete on public.photo_likes for delete to authenticated using (user_id = auth.uid());

alter table public.photo_saves enable row level security;
revoke all on public.photo_saves from anon, authenticated;
grant select, delete on public.photo_saves to authenticated;
grant insert (user_id, photo_id, created_at) on public.photo_saves to authenticated;
create policy photo_saves_select on public.photo_saves for select to authenticated using (user_id = auth.uid());
create policy photo_saves_insert on public.photo_saves for insert to authenticated with check (user_id = auth.uid());
create policy photo_saves_delete on public.photo_saves for delete to authenticated using (user_id = auth.uid());

alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select on public.follows to anon, authenticated;
grant insert (follower, following, created_at) on public.follows to authenticated;
grant delete on public.follows to authenticated;
create policy follows_select on public.follows for select to anon, authenticated using (true);
create policy follows_insert on public.follows for insert to authenticated with check (follower = auth.uid());
create policy follows_delete on public.follows for delete to authenticated using (follower = auth.uid());

alter table public.friends enable row level security;
revoke all on public.friends from anon, authenticated;
grant select on public.friends to authenticated;
create policy friends_select on public.friends for select to authenticated using (user_id = auth.uid() or friend_id = auth.uid() or public.is_admin());

alter table public.friend_requests enable row level security;
revoke all on public.friend_requests from anon, authenticated;
grant select, delete on public.friend_requests to authenticated;
grant insert (from_id, to_id, created_at) on public.friend_requests to authenticated;
create policy friend_requests_select on public.friend_requests for select to authenticated using (from_id = auth.uid() or to_id = auth.uid() or public.is_admin());
create policy friend_requests_insert on public.friend_requests for insert to authenticated with check (from_id = auth.uid());
create policy friend_requests_delete on public.friend_requests for delete to authenticated using (from_id = auth.uid() or to_id = auth.uid());

alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocker, blocked, created_at) on public.blocks to authenticated;
create policy blocks_select on public.blocks for select to authenticated using (blocker = auth.uid() or blocked = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker = auth.uid());

alter table public.chats enable row level security;
revoke all on public.chats from anon, authenticated;
grant select on public.chats to anon, authenticated;
grant update (name, description, photo) on public.chats to authenticated;
grant delete on public.chats to authenticated;
create policy chats_select on public.chats for select to anon, authenticated using (type = 'group' or public.is_chat_member(id) or public.is_chat_creator(id));
create policy chats_update on public.chats for update to authenticated using (public.is_chat_creator(id)) with check (public.is_chat_creator(id));
create policy chats_delete on public.chats for delete to authenticated using (public.is_chat_creator(id) or public.is_admin());

alter table public.chat_members enable row level security;
revoke all on public.chat_members from anon, authenticated;
grant select on public.chat_members to authenticated;
grant update (read_at, delivered_at) on public.chat_members to authenticated;
create policy chat_members_select on public.chat_members for select to authenticated using (user_id = auth.uid() or public.is_chat_member(chat_id) or public.is_chat_creator(chat_id));
create policy chat_members_update on public.chat_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, delete on public.messages to authenticated;
grant insert (id, chat_id, uid, text, kind, media_url, file_name, file_size, mime_type, duration_ms, poll, reply_to, system_event, created_at) on public.messages to authenticated;
create policy messages_select on public.messages for select to authenticated using (public.is_chat_member(chat_id) or public.is_admin());
create policy messages_insert on public.messages for insert to authenticated with check (uid = auth.uid() and public.is_chat_member(chat_id));
create policy messages_delete on public.messages for delete to authenticated using (uid = auth.uid() or public.is_admin());

alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon, authenticated;
grant select, delete on public.poll_votes to authenticated;
grant insert (chat_id, message_id, user_id, option_id) on public.poll_votes to authenticated;
grant update (option_id) on public.poll_votes to authenticated;
create policy poll_votes_select on public.poll_votes for select to authenticated using (public.is_chat_member(chat_id));
create policy poll_votes_insert on public.poll_votes for insert to authenticated with check (user_id = auth.uid() and public.is_chat_member(chat_id));
create policy poll_votes_update on public.poll_votes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_chat_member(chat_id));
create policy poll_votes_delete on public.poll_votes for delete to authenticated using (user_id = auth.uid());

alter table public.chat_activity enable row level security;
revoke all on public.chat_activity from anon, authenticated;
grant select, update on public.chat_activity to authenticated;
grant insert (chat_id, user_id, typing_at, recording_at) on public.chat_activity to authenticated;
create policy chat_activity_select on public.chat_activity for select to authenticated using (public.is_chat_member(chat_id));

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant insert (id, user_id, type, actor_uid, chat_id, chat_name, post_id, comment_id, text, read, created_at) on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy notifications_insert on public.notifications for insert to authenticated with check (
  (actor_uid = auth.uid() and (type <> 'message' or chat_id is null or public.is_chat_member(chat_id))) or user_id = auth.uid()
);
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid() or public.is_admin());

alter table public.withdrawals enable row level security;
revoke all on public.withdrawals from anon, authenticated;
grant select on public.withdrawals to authenticated;
grant insert (id, uid, method, name, phone, amount, status, created_at) on public.withdrawals to authenticated;
grant update (status, note, processed_at) on public.withdrawals to authenticated;
create policy withdrawals_select on public.withdrawals for select to authenticated using (uid = auth.uid() or public.is_admin());
create policy withdrawals_insert on public.withdrawals for insert to authenticated with check (uid = auth.uid() and status = 'pending');
create policy withdrawals_update on public.withdrawals for update to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.verification_orders enable row level security;
revoke all on public.verification_orders from anon, authenticated;
grant select on public.verification_orders to authenticated;
grant insert (id, uid, method, amount_mt, name, phone, status, created_at) on public.verification_orders to authenticated;
grant update (status, started_at, expires_at, processed_at) on public.verification_orders to authenticated;
create policy verification_orders_select on public.verification_orders for select to authenticated using (uid = auth.uid() or public.is_admin());
create policy verification_orders_insert on public.verification_orders for insert to authenticated with check (uid = auth.uid() and status = 'pending');
create policy verification_orders_update on public.verification_orders for update to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.ad_orders enable row level security;
revoke all on public.ad_orders from anon, authenticated;
grant select on public.ad_orders to authenticated;
grant insert (id, uid, post_id, sponsor, location, budget_usd, amount_mt, days, method, name, phone, status, created_at) on public.ad_orders to authenticated;
grant update (status, started_at, expires_at, processed_at) on public.ad_orders to authenticated;
create policy ad_orders_select on public.ad_orders for select to authenticated using (uid = auth.uid() or public.is_admin());
create policy ad_orders_insert on public.ad_orders for insert to authenticated with check (uid = auth.uid() and status = 'pending');
create policy ad_orders_update on public.ad_orders for update to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.commissions enable row level security;
revoke all on public.commissions from anon, authenticated;
grant select on public.commissions to authenticated;
create policy commissions_select on public.commissions for select to authenticated using (uid = auth.uid() or public.is_admin());

alter table public.spends enable row level security;
revoke all on public.spends from anon, authenticated;
grant select on public.spends to authenticated;
create policy spends_select on public.spends for select to authenticated using (uid = auth.uid() or public.is_admin());

alter table public.payout_methods enable row level security;
revoke all on public.payout_methods from anon, authenticated;
grant select, update on public.payout_methods to authenticated;
grant insert (user_id, method, name, phone) on public.payout_methods to authenticated;
create policy payout_methods_select on public.payout_methods for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy payout_methods_insert on public.payout_methods for insert to authenticated with check (user_id = auth.uid());
create policy payout_methods_update on public.payout_methods for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.creator_requests enable row level security;
revoke all on public.creator_requests from anon, authenticated;
grant select on public.creator_requests to authenticated;
create policy creator_requests_select on public.creator_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());

alter table public.identity_checks enable row level security;
revoke all on public.identity_checks from anon, authenticated;
grant select on public.identity_checks to authenticated;
create policy identity_checks_select on public.identity_checks for select to authenticated using (user_id = auth.uid() or public.is_admin());

alter table public.tickets enable row level security;
revoke all on public.tickets from anon, authenticated;
grant select on public.tickets to authenticated;
grant insert (id, uid, subject, category, message, status, created_at) on public.tickets to authenticated;
grant update (status) on public.tickets to authenticated;
create policy tickets_select on public.tickets for select to authenticated using (uid = auth.uid() or public.is_admin());
create policy tickets_insert on public.tickets for insert to authenticated with check (uid = auth.uid() and status = 'open');
create policy tickets_update on public.tickets for update to authenticated using (uid = auth.uid() or public.is_admin()) with check (uid = auth.uid() or public.is_admin());

alter table public.ticket_replies enable row level security;
revoke all on public.ticket_replies from anon, authenticated;
grant select on public.ticket_replies to authenticated;
grant insert (id, ticket_id, from_role, text, created_at) on public.ticket_replies to authenticated;
create policy ticket_replies_select on public.ticket_replies for select to authenticated using (
  exists (select 1 from public.tickets t where t.id = ticket_replies.ticket_id)
);
create policy ticket_replies_insert on public.ticket_replies for insert to authenticated with check (
  exists (select 1 from public.tickets t where t.id = ticket_replies.ticket_id) and (public.is_admin() or from_role = 'user')
);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (id, reporter_uid, target_type, target_id, target_uid, reason, note, status, created_at) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
create policy reports_select on public.reports for select to authenticated using (reporter_uid = auth.uid() or public.is_admin());
create policy reports_insert on public.reports for insert to authenticated with check (reporter_uid = auth.uid() and status = 'open');
create policy reports_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant insert, update, delete on public.app_settings to authenticated;
create policy app_settings_select on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_insert on public.app_settings for insert to authenticated with check (public.is_admin());
create policy app_settings_update on public.app_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy app_settings_delete on public.app_settings for delete to authenticated using (public.is_admin());

alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;
grant select on public.referrals to authenticated;
create policy referrals_select on public.referrals for select to authenticated using (inviter_id = auth.uid() or invited_id = auth.uid() or public.is_admin());

alter table public.referral_clicks enable row level security;
revoke all on public.referral_clicks from anon, authenticated;
grant select on public.referral_clicks to authenticated;
grant insert (id, uid, created_at) on public.referral_clicks to anon, authenticated;
create policy referral_clicks_select on public.referral_clicks for select to authenticated using (uid = auth.uid() or public.is_admin());
create policy referral_clicks_insert on public.referral_clicks for insert to anon, authenticated with check (true);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (id, uid, endpoint, p256dh, auth_key, created_at, user_agent) on public.push_subscriptions to authenticated;
grant update (endpoint, p256dh, auth_key, created_at, user_agent) on public.push_subscriptions to authenticated;
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated using (uid = auth.uid());
create policy push_subscriptions_insert on public.push_subscriptions for insert to authenticated with check (uid = auth.uid());
create policy push_subscriptions_update on public.push_subscriptions for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated using (uid = auth.uid());

alter table public.legacy_uid_map enable row level security;
revoke all on public.legacy_uid_map from anon, authenticated;
grant select on public.legacy_uid_map to anon, authenticated;
create policy legacy_uid_map_select on public.legacy_uid_map for select to anon, authenticated using (true);

alter table public.legacy_backup enable row level security;
revoke all on public.legacy_backup from anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

revoke all on function public.purchase_verification_wallet() from public, anon;
revoke all on function public.boost_post_wallet(text, numeric, text, text) from public, anon;
revoke all on function public.complete_onboarding() from public, anon;
revoke all on function public.request_creator_monetization(integer, integer, integer) from public, anon;
revoke all on function public.submit_identity_check(text, text) from public, anon;
revoke all on function public.open_dm(uuid) from public, anon;
revoke all on function public.create_group(text, text, text, text, uuid[]) from public, anon;
revoke all on function public.join_group(text, text) from public, anon;
revoke all on function public.leave_group(text) from public, anon;
revoke all on function public.set_message_reaction(text, text, text) from public, anon;
revoke all on function public.mark_chat_read(text) from public, anon;
revoke all on function public.mark_chat_delivered(text) from public, anon;
revoke all on function public.set_chat_activity(text, boolean, boolean) from public, anon;
revoke all on function public.set_typing(text, boolean) from public, anon;
revoke all on function public.set_recording(text, boolean) from public, anon;
revoke all on function public.accept_friend_request(uuid) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.admin_grant_bonus(uuid, numeric, text) from public, anon;
revoke all on function public.admin_update_user(uuid, boolean, integer, jsonb) from public, anon;
revoke all on function public.admin_boost_post(text, integer) from public, anon;
revoke all on function public.admin_set_suspended(uuid, text) from public, anon;
revoke all on function public.admin_clear_suspension(uuid) from public, anon;
revoke all on function public.admin_approve_verification(text) from public, anon;
revoke all on function public.admin_approve_ad(text) from public, anon;
revoke all on function public.admin_set_creator_request(uuid, text) from public, anon;
revoke all on function public.admin_decide_identity_check(uuid, boolean, text) from public, anon;
revoke all on function public.add_group_system_message(text, uuid, text, text) from public, anon;
revoke all on function public.wallet_available(uuid) from public, anon;

grant execute on function public.purchase_verification_wallet() to authenticated;
grant execute on function public.boost_post_wallet(text, numeric, text, text) to authenticated;
grant execute on function public.complete_onboarding() to authenticated;
grant execute on function public.request_creator_monetization(integer, integer, integer) to authenticated;
grant execute on function public.submit_identity_check(text, text) to authenticated;
grant execute on function public.open_dm(uuid) to authenticated;
grant execute on function public.create_group(text, text, text, text, uuid[]) to authenticated;
grant execute on function public.join_group(text, text) to authenticated;
grant execute on function public.leave_group(text) to authenticated;
grant execute on function public.set_message_reaction(text, text, text) to authenticated;
grant execute on function public.mark_chat_read(text) to authenticated;
grant execute on function public.mark_chat_delivered(text) to authenticated;
grant execute on function public.set_chat_activity(text, boolean, boolean) to authenticated;
grant execute on function public.set_typing(text, boolean) to authenticated;
grant execute on function public.set_recording(text, boolean) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.admin_grant_bonus(uuid, numeric, text) to authenticated;
grant execute on function public.admin_update_user(uuid, boolean, integer, jsonb) to authenticated;
grant execute on function public.admin_boost_post(text, integer) to authenticated;
grant execute on function public.admin_set_suspended(uuid, text) to authenticated;
grant execute on function public.admin_clear_suspension(uuid) to authenticated;
grant execute on function public.admin_approve_verification(text) to authenticated;
grant execute on function public.admin_approve_ad(text) to authenticated;
grant execute on function public.admin_set_creator_request(uuid, text) to authenticated;
grant execute on function public.admin_decide_identity_check(uuid, boolean, text) to authenticated;
grant execute on function public.wallet_available(uuid) to authenticated;

/* ---------------- Storage buckets ---------------- */

insert into storage.buckets (id, name, public, file_size_limit) values ('media', 'media', true, 52428800) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('identity', 'identity', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('backups', 'backups', false) on conflict (id) do nothing;

drop policy if exists media_public_read on storage.objects;
drop policy if exists media_owner_insert on storage.objects;
drop policy if exists media_owner_update on storage.objects;
drop policy if exists media_owner_delete on storage.objects;
drop policy if exists identity_owner_read on storage.objects;
drop policy if exists identity_owner_insert on storage.objects;
drop policy if exists identity_owner_delete on storage.objects;

create policy media_public_read on storage.objects for select to anon, authenticated using (bucket_id = 'media');
create policy media_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy media_owner_update on storage.objects for update to authenticated using (bucket_id = 'media' and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy media_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy identity_owner_read on storage.objects for select to authenticated using (bucket_id = 'identity' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
create policy identity_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'identity' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy identity_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'identity' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

/* ---------------- Realtime publication ---------------- */

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','profile_private','posts','post_likes','post_views','comments','comment_likes','saves','stories','story_views',
    'profile_photos','photo_likes','photo_saves','follows','friends','friend_requests','blocks','chats','chat_members','messages',
    'poll_votes','chat_activity','notifications','withdrawals','verification_orders','ad_orders','commissions','spends',
    'payout_methods','creator_requests','identity_checks','tickets','ticket_replies','reports','app_settings','referrals',
    'referral_clicks','push_subscriptions'
  ] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
