-- WorldChat: enforce blocks on content, comments, follows and direct messages (idempotent).

-- True when the signed-in user and p_other have blocked each other in either direction.
create or replace function public.is_blocked_with(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.blocks b
    where (b.blocker = auth.uid() and b.blocked = p_other)
       or (b.blocked = auth.uid() and b.blocker = p_other)
  )
$$;
revoke all on function public.is_blocked_with(uuid) from public, anon;
grant execute on function public.is_blocked_with(uuid) to authenticated, service_role;

-- True when a DM contains a member blocked by (or blocking) the signed-in user.
create or replace function public.dm_has_block(p_chat text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.chats c
    join public.chat_members m on m.chat_id = c.id
    join public.blocks b on (
      (b.blocker = auth.uid() and b.blocked = m.user_id)
      or (b.blocked = auth.uid() and b.blocker = m.user_id)
    )
    where c.id = p_chat and c.type = 'dm' and m.user_id <> auth.uid()
  )
$$;
revoke all on function public.dm_has_block(text) from public, anon;
grant execute on function public.dm_has_block(text) to authenticated, service_role;

-- True when the post belongs to an account connected to the signed-in user by a block.
create or replace function public.comment_blocked(p_post text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post
      and p.uid <> auth.uid()
      and exists (
        select 1 from public.blocks b
        where (b.blocker = auth.uid() and b.blocked = p.uid)
           or (b.blocked = auth.uid() and b.blocker = p.uid)
      )
  )
$$;
revoke all on function public.comment_blocked(text) from public, anon;
grant execute on function public.comment_blocked(text) to authenticated, service_role;

-- Posts and stories from blocked accounts stay hidden for signed-in users; anon keeps public reads.
drop policy if exists posts_select on public.posts;
drop policy if exists posts_select_anon on public.posts;
drop policy if exists posts_select_auth on public.posts;
create policy posts_select_anon on public.posts for select to anon using (true);
create policy posts_select_auth on public.posts for select to authenticated using (
  uid = auth.uid() or not public.is_blocked_with(uid)
);

drop policy if exists stories_select on public.stories;
drop policy if exists stories_select_anon on public.stories;
drop policy if exists stories_select_auth on public.stories;
create policy stories_select_anon on public.stories for select to anon using (true);
create policy stories_select_auth on public.stories for select to authenticated using (
  uid = auth.uid() or not public.is_blocked_with(uid)
);

-- Direct messages cannot be sent across a block in either direction.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated with check (
  uid = auth.uid()
  and public.is_chat_member(chat_id)
  and not public.dm_has_block(chat_id)
);

-- Comments, follows and friend requests cannot cross a block either.
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated with check (
  uid = auth.uid() and not public.comment_blocked(post_id)
);

drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated with check (
  follower = auth.uid() and not public.is_blocked_with(following)
);

drop policy if exists friend_requests_insert on public.friend_requests;
create policy friend_requests_insert on public.friend_requests for insert to authenticated with check (
  from_id = auth.uid() and not public.is_blocked_with(to_id)
);

-- Opening a brand-new DM across a block is rejected at the database too.
create or replace function public.open_dm(p_other uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id text;
  v_now bigint := public.now_ms();
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if p_other is null or p_other = v_uid then raise exception 'Conversa inválida.'; end if;
  if public.is_blocked_with(p_other) then
    raise exception 'Não pode enviar mensagens a este contacto.' using errcode = '42501';
  end if;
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
revoke all on function public.open_dm(uuid) from public, anon;
grant execute on function public.open_dm(uuid) to authenticated, service_role;
