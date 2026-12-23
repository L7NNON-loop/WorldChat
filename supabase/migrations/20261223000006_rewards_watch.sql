-- Rewards v2: 10 MT for every 50 views on a post, plus 1 MT per finished reel from another creator.

create or replace function public.wallet_available(p_uid uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  with earned as (
    select coalesce(sum(((p.view_count + coalesce(p.bonus_views, 0)) / 50) * 10), 0)::numeric as total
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

create table if not exists public.watch_rewards (
  post_id text not null references public.posts(id) on delete cascade,
  uid uuid not null,
  amount numeric not null default 1,
  day date not null default (now() at time zone 'utc')::date,
  created_at bigint not null default public.now_ms(),
  primary key (post_id, uid, day)
);
create index if not exists watch_rewards_uid_idx on public.watch_rewards (uid);

alter table public.watch_rewards enable row level security;
revoke all on public.watch_rewards from anon, authenticated;
grant select on public.watch_rewards to authenticated;
drop policy if exists watch_rewards_select_own on public.watch_rewards;
create policy watch_rewards_select_own on public.watch_rewards for select to authenticated using (uid = auth.uid());

create or replace function public.claim_watch_reward(p_post_id text) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_type text;
  v_now bigint := public.now_ms();
  v_day date := (now() at time zone 'utc')::date;
  v_inserted integer;
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  select uid, type into v_owner, v_type from public.posts where id = p_post_id;
  if not found then return 0; end if;
  -- Only other people's videos pay; watching your own posts never earns.
  if v_owner = v_uid then return 0; end if;
  if v_type <> 'video' then return 0; end if;
  -- A view must be registered first so watching is what unlocks the reward.
  if not exists (select 1 from public.post_views where post_id = p_post_id and uid = v_uid) then return 0; end if;
  insert into public.watch_rewards (post_id, uid, amount, day, created_at)
    values (p_post_id, v_uid, 1, v_day, v_now)
    on conflict (post_id, uid, day) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then return 0; end if;
  return 1;
end $$;

revoke all on function public.claim_watch_reward(text) from public, anon;
grant execute on function public.claim_watch_reward(text) to authenticated, service_role;
