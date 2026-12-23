-- WorldChat: Firebase RTDB -> Supabase Postgres schema
create or replace function public.now_ms() returns bigint language sql stable as $$ select (extract(epoch from now()) * 1000)::bigint $$;

create table if not exists public.profiles (
  id uuid primary key,
  name text not null default '',
  username text,
  username_key text unique,
  avatar text,
  cover text,
  avatar_updated_at bigint,
  cover_updated_at bigint,
  bio text not null default '',
  links jsonb,
  country text,
  city text,
  category text,
  account_type text,
  private boolean not null default false,
  verified boolean not null default false,
  verified_until bigint,
  verified_plan jsonb,
  bonus_followers integer not null default 0,
  medals jsonb,
  invited_by uuid,
  onboarded boolean not null default false,
  onboarding_step integer not null default 0,
  online boolean not null default false,
  last_seen bigint,
  created_at bigint not null default public.now_ms()
);

create table if not exists public.profile_private (
  user_id uuid primary key,
  email text,
  is_admin boolean not null default false,
  suspended boolean not null default false,
  suspended_reason text,
  suspended_at bigint
);

create table if not exists public.posts (
  id text primary key,
  uid uuid not null,
  type text not null default 'image',
  media_url text,
  caption text not null default '',
  category text not null default '',
  location text,
  music jsonb,
  text_style jsonb,
  media_filter text,
  balance jsonb,
  stats jsonb,
  ad jsonb,
  push_sent_at bigint,
  created_at bigint not null,
  view_count integer not null default 0,
  like_count integer not null default 0,
  comment_count integer not null default 0,
  bonus_views integer
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_uid_idx on public.posts (uid);

create table if not exists public.post_likes (
  post_id text not null references public.posts(id) on delete cascade,
  uid uuid not null,
  value text not null,
  created_at bigint not null default public.now_ms(),
  primary key (post_id, uid)
);

create table if not exists public.post_views (
  post_id text not null references public.posts(id) on delete cascade,
  uid uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (post_id, uid)
);

create table if not exists public.comments (
  id text primary key,
  post_id text not null references public.posts(id) on delete cascade,
  uid uuid not null,
  text text not null default '',
  gif text,
  reply_to text,
  reply_to_uid uuid,
  created_at bigint not null default public.now_ms()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.comment_likes (
  post_id text not null references public.posts(id) on delete cascade,
  comment_id text not null,
  uid uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (post_id, comment_id, uid)
);

create table if not exists public.saves (
  user_id uuid not null,
  post_id text not null references public.posts(id) on delete cascade,
  created_at bigint not null default public.now_ms(),
  primary key (user_id, post_id)
);

create table if not exists public.stories (
  id text primary key,
  uid uuid not null,
  type text not null default 'image',
  media_url text not null default '',
  caption text not null default '',
  music jsonb,
  media_filter text,
  push_sent_at bigint,
  created_at bigint not null,
  expires_at bigint not null
);
create index if not exists stories_expires_idx on public.stories (expires_at desc);

create table if not exists public.story_views (
  story_id text not null references public.stories(id) on delete cascade,
  user_id uuid not null,
  viewed_at bigint not null default public.now_ms(),
  primary key (story_id, user_id)
);

create table if not exists public.profile_photos (
  id text primary key,
  user_id uuid not null,
  url text not null,
  kind text not null default 'avatar',
  created_at bigint not null default public.now_ms()
);
create index if not exists profile_photos_user_idx on public.profile_photos (user_id, created_at desc);

create table if not exists public.photo_likes (
  photo_id text not null,
  user_id uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (photo_id, user_id)
);

create table if not exists public.photo_saves (
  user_id uuid not null,
  photo_id text not null,
  created_at bigint not null default public.now_ms(),
  primary key (user_id, photo_id)
);

create table if not exists public.follows (
  follower uuid not null,
  following uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (follower, following)
);

create table if not exists public.friends (
  user_id uuid not null,
  friend_id uuid not null,
  since bigint not null default public.now_ms(),
  primary key (user_id, friend_id)
);

create table if not exists public.friend_requests (
  from_id uuid not null,
  to_id uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (from_id, to_id)
);

create table if not exists public.blocks (
  blocker uuid not null,
  blocked uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (blocker, blocked)
);

create table if not exists public.chats (
  id text primary key,
  type text not null default 'dm',
  name text,
  photo text,
  description text,
  created_by uuid not null,
  created_at bigint,
  updated_at bigint not null default 0,
  last_message text not null default '',
  last_message_kind text,
  last_sender uuid
);

create table if not exists public.chat_members (
  chat_id text not null references public.chats(id) on delete cascade,
  user_id uuid not null,
  is_admin boolean not null default false,
  joined_at bigint not null default 0,
  read_at bigint,
  delivered_at bigint,
  primary key (chat_id, user_id)
);
create index if not exists chat_members_user_idx on public.chat_members (user_id);

create table if not exists public.messages (
  id text primary key,
  chat_id text not null references public.chats(id) on delete cascade,
  uid uuid not null,
  text text not null default '',
  kind text not null default 'text',
  media_url text,
  file_name text,
  file_size bigint,
  mime_type text,
  duration_ms bigint,
  poll jsonb,
  reply_to jsonb,
  reactions jsonb,
  system_event text,
  created_at bigint not null default public.now_ms()
);
create index if not exists messages_chat_idx on public.messages (chat_id, created_at);

create table if not exists public.poll_votes (
  chat_id text not null references public.chats(id) on delete cascade,
  message_id text not null,
  user_id uuid not null,
  option_id text not null,
  primary key (chat_id, message_id, user_id)
);

create table if not exists public.chat_activity (
  chat_id text not null references public.chats(id) on delete cascade,
  user_id uuid not null,
  typing_at bigint,
  recording_at bigint,
  primary key (chat_id, user_id)
);

create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null,
  type text not null,
  actor_uid uuid,
  chat_id text,
  chat_name text,
  post_id text,
  comment_id text,
  text text,
  read boolean not null default false,
  created_at bigint not null default public.now_ms(),
  pushed_at bigint
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.withdrawals (
  id text primary key,
  uid uuid not null,
  method text not null,
  name text not null,
  phone text not null,
  amount numeric not null,
  status text not null default 'pending',
  note text,
  processed_at bigint,
  created_at bigint not null default public.now_ms()
);

create table if not exists public.verification_orders (
  id text primary key,
  uid uuid not null,
  method text not null,
  amount_mt numeric not null default 0,
  name text,
  phone text,
  status text not null default 'pending',
  created_at bigint not null default public.now_ms(),
  started_at bigint,
  expires_at bigint,
  processed_at bigint
);

create table if not exists public.ad_orders (
  id text primary key,
  uid uuid not null,
  post_id text,
  sponsor text,
  location text,
  budget_usd numeric not null default 0,
  amount_mt numeric not null default 0,
  days integer not null default 1,
  method text,
  name text,
  phone text,
  status text not null default 'pending',
  created_at bigint not null default public.now_ms(),
  started_at bigint,
  expires_at bigint,
  processed_at bigint
);

create table if not exists public.commissions (
  id text primary key,
  uid uuid not null,
  amount numeric not null,
  label text,
  created_at bigint not null default public.now_ms()
);
create index if not exists commissions_uid_idx on public.commissions (uid);

create table if not exists public.spends (
  id text primary key,
  uid uuid not null,
  amount numeric not null,
  label text,
  created_at bigint not null default public.now_ms()
);
create index if not exists spends_uid_idx on public.spends (uid);

create table if not exists public.payout_methods (
  user_id uuid primary key,
  method text not null,
  name text not null,
  phone text not null
);

create table if not exists public.creator_requests (
  user_id uuid primary key,
  status text not null default 'pending',
  followers integer not null default 0,
  posts integer not null default 0,
  views integer not null default 0,
  created_at bigint not null default public.now_ms()
);

create table if not exists public.identity_checks (
  user_id uuid primary key,
  document_url text not null,
  portrait_url text not null,
  status text not null default 'pending',
  outcome text,
  message text,
  created_at bigint not null default public.now_ms(),
  review_due_at bigint,
  decided_at bigint,
  reviewed_by uuid
);

create table if not exists public.tickets (
  id text primary key,
  uid uuid not null,
  subject text not null,
  category text not null,
  message text not null,
  status text not null default 'open',
  created_at bigint not null default public.now_ms()
);

create table if not exists public.ticket_replies (
  id text primary key,
  ticket_id text not null references public.tickets(id) on delete cascade,
  from_role text not null,
  text text not null,
  created_at bigint not null default public.now_ms()
);

create table if not exists public.reports (
  id text primary key,
  reporter_uid uuid not null,
  target_type text not null,
  target_id text not null,
  target_uid uuid,
  reason text not null,
  note text,
  status text not null default 'open',
  created_at bigint not null default public.now_ms()
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null
);

create table if not exists public.referrals (
  inviter_id uuid not null,
  invited_id uuid not null,
  created_at bigint not null default public.now_ms(),
  primary key (inviter_id, invited_id)
);

create table if not exists public.referral_clicks (
  id text primary key,
  uid uuid not null,
  created_at bigint not null default public.now_ms()
);
create index if not exists referral_clicks_uid_idx on public.referral_clicks (uid);

create table if not exists public.push_subscriptions (
  id text primary key,
  uid uuid not null,
  endpoint text not null,
  p256dh text,
  auth_key text,
  created_at bigint not null default public.now_ms(),
  user_agent text
);
create index if not exists push_subscriptions_uid_idx on public.push_subscriptions (uid);

create table if not exists public.legacy_uid_map (
  legacy_uid text primary key,
  user_id uuid not null unique
);

create table if not exists public.legacy_backup (
  collection text not null,
  key text not null,
  data jsonb not null,
  primary key (collection, key)
);
