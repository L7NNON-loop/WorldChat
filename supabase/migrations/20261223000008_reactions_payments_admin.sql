-- Reactions, manual mobile-money payment proof, admin order review and account removal.

-- Records, changes or clears the signed-in user's reaction on a post. The trigger on
-- post_likes keeps posts.like_count in sync for inserts/deletes, and value changes leave it intact.
create or replace function public.set_post_reaction(p_post_id text, p_value text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_value text := nullif(btrim(coalesce(p_value, '')), '');
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if v_value is not null and v_value not in ('love', 'fire', 'laugh', 'wow', 'sad', 'clap') then
    raise exception 'invalid reaction' using errcode = '22023';
  end if;
  if not exists (select 1 from public.posts p where p.id = p_post_id) then
    raise exception 'post not found' using errcode = 'P0002';
  end if;

  if v_value is null then
    delete from public.post_likes where post_id = p_post_id and uid = v_uid;
  else
    insert into public.post_likes (post_id, uid, value, created_at)
    values (p_post_id, v_uid, v_value, public.now_ms())
    on conflict (post_id, uid) do update set value = excluded.value;
  end if;

  return v_value;
end;
$$;
revoke all on function public.set_post_reaction(text, text) from public, anon;
grant execute on function public.set_post_reaction(text, text) to authenticated, service_role;

-- Toggles the signed-in user's like on a comment and returns true when the comment is now liked.
create or replace function public.toggle_comment_like(p_post_id text, p_comment_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_removed integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.comments c where c.id = p_comment_id and c.post_id = p_post_id
  ) then
    raise exception 'comment not found' using errcode = 'P0002';
  end if;

  delete from public.comment_likes
  where post_id = p_post_id and comment_id = p_comment_id and uid = v_uid;
  get diagnostics v_removed = row_count;
  if v_removed > 0 then
    return false;
  end if;

  insert into public.comment_likes (post_id, comment_id, uid, created_at)
  values (p_post_id, p_comment_id, v_uid, public.now_ms())
  on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.toggle_comment_like(text, text) from public, anon;
grant execute on function public.toggle_comment_like(text, text) to authenticated, service_role;

-- Mobile-money payment proof submitted by the buyer, reviewed by an administrator.
alter table public.verification_orders add column if not exists payment_proof text;
alter table public.verification_orders add column if not exists rejection_reason text;
alter table public.ad_orders add column if not exists payment_proof text;
alter table public.ad_orders add column if not exists rejection_reason text;

grant select (payment_proof, rejection_reason) on public.verification_orders to authenticated;
grant insert (payment_proof) on public.verification_orders to authenticated;
grant select (payment_proof, rejection_reason) on public.ad_orders to authenticated;
grant insert (payment_proof) on public.ad_orders to authenticated;

-- Rejects a pending verification or advertising order with a reason the buyer can read.
create or replace function public.admin_reject_order(p_kind text, p_order_id text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Pagamento não confirmado. Contacte o suporte.');
  v_now bigint := public.now_ms();
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind = 'verification' then
    update public.verification_orders
    set status = 'rejected', rejection_reason = left(v_reason, 400), processed_at = v_now
    where id = p_order_id and status = 'pending';
  elsif p_kind = 'ad' then
    update public.ad_orders
    set status = 'rejected', rejection_reason = left(v_reason, 400), processed_at = v_now
    where id = p_order_id and status = 'pending';
  else
    raise exception 'invalid order kind' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.admin_reject_order(text, text, text) from public, anon;
grant execute on function public.admin_reject_order(text, text, text) to authenticated, service_role;

-- Deletes every row that belongs to an account. Allowed for administrators and the service role.
create or replace function public.admin_purge_user(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_ids text[];
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(array_agg(id), '{}'::text[]) into v_post_ids from public.posts where uid = p_uid;

  delete from public.comment_likes where uid = p_uid or post_id = any(v_post_ids);
  delete from public.post_likes where uid = p_uid or post_id = any(v_post_ids);
  delete from public.post_views where uid = p_uid or post_id = any(v_post_ids);
  delete from public.watch_rewards where uid = p_uid or post_id = any(v_post_ids);
  delete from public.saves where user_id = p_uid or post_id = any(v_post_ids);
  delete from public.comments where uid = p_uid or post_id = any(v_post_ids);
  delete from public.posts where uid = p_uid;

  delete from public.follows where follower = p_uid or following = p_uid;
  delete from public.friend_requests where from_id = p_uid or to_id = p_uid;
  delete from public.friends where user_id = p_uid or friend_id = p_uid;
  delete from public.blocks where blocker = p_uid or blocked = p_uid;
  delete from public.story_views where user_id = p_uid;
  delete from public.stories where uid = p_uid;
  delete from public.notifications where user_id = p_uid or actor_uid = p_uid;
  delete from public.messages where uid = p_uid;
  delete from public.poll_votes where user_id = p_uid;
  delete from public.chat_members where user_id = p_uid;
  delete from public.photo_likes where user_id = p_uid;
  delete from public.photo_saves where user_id = p_uid;
  delete from public.profile_photos where user_id = p_uid;
  delete from public.push_subscriptions where uid = p_uid;
  delete from public.verification_orders where uid = p_uid;
  delete from public.ad_orders where uid = p_uid;
  delete from public.withdrawals where uid = p_uid;
  delete from public.ticket_replies where ticket_id in (select id from public.tickets where uid = p_uid);
  delete from public.tickets where uid = p_uid;
  delete from public.reports where reporter_uid = p_uid or target_uid = p_uid;
  delete from public.payout_methods where user_id = p_uid;
  delete from public.creator_requests where user_id = p_uid;
  delete from public.referrals where inviter_id = p_uid or invited_id = p_uid;
  delete from public.referral_clicks where uid = p_uid;
  delete from public.commissions where uid = p_uid;
  delete from public.spends where uid = p_uid;
  delete from public.identity_checks where user_id = p_uid;
  delete from public.legacy_uid_map where user_id = p_uid;
  delete from public.profile_private where user_id = p_uid;
  delete from public.profiles where id = p_uid;
end;
$$;
revoke all on function public.admin_purge_user(uuid) from public, anon;
grant execute on function public.admin_purge_user(uuid) to authenticated, service_role;

-- Short-lived password chosen in the sign-in help chat, applied after the person confirms by email.
create table if not exists public.password_reset_requests (
  user_id uuid primary key,
  sealed_token text not null,
  created_at bigint not null,
  expires_at bigint not null
);
alter table public.password_reset_requests enable row level security;
revoke all on public.password_reset_requests from anon, authenticated;
