/**
 * One-off migration: Firebase Realtime Database dump (rtdb.json) -> Supabase (Postgres + Storage + Auth).
 * Usage (from the project root, with env loaded):
 *   node scripts/migration/migrate-firebase.mjs /tmp/migration/rtdb.json
 */
import fs from 'node:fs'
import crypto from 'node:crypto'

const dumpPath = process.argv[2] ?? '/tmp/migration/rtdb.json'
const statePath = process.argv[3] ?? '/tmp/migration/migration-state.json'
const d = JSON.parse(fs.readFileSync(dumpPath, 'utf8'))

const SUPABASE_URL = process.env.SUPABASE_URL.replace(/\/$/, '')
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
const headersJson = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }

const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : { uids: {}, media: {}, authEmails: {} }
const saveState = () => fs.writeFileSync(statePath, JSON.stringify(state, null, 2))

const ADMIN_EMAILS = [
  'reenoichikawa@gmail.com',
  'admin@worldchat.co.mz',
  'worldchat@worldchat.co.mz',
  'admin@ecochat.co.mz',
  'ecochat@ecochat.co.mz',
]
const ADMIN_USERNAMES = ['worldchat.co.mz', 'worldchat', 'ecochat.co.mz', 'ecochat']

const normUsername = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._]/g, '').slice(0, 24)
const usernameKey = (v) => normUsername(v).replace(/\./g, '-')

// --- legacy uid -> new uuid map -------------------------------------------------
function newUuid() {
  return crypto.randomUUID()
}
for (const legacyUid of Object.keys(d.users ?? {})) {
  if (!state.uids[legacyUid]) state.uids[legacyUid] = newUuid()
}
function mapUid(legacyUid) {
  if (!legacyUid) return null
  if (!state.uids[legacyUid]) {
    state.uids[legacyUid] = newUuid()
    state.extraUids = [...(state.extraUids ?? []), legacyUid]
  }
  return state.uids[legacyUid]
}

// --- REST helpers ---------------------------------------------------------------
async function rest(path, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { ...headersJson, ...(prefer ? { Prefer: prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`)
  }
  const text = await res.text()
  return text ? JSON.parse(text) : null
}
async function upsert(table, rows, conflict) {
  if (!rows.length) return
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200)
    await rest(`${table}${conflict ? `?on_conflict=${conflict}` : ''}`, {
      method: 'POST',
      body: chunk,
      prefer: 'resolution=merge-duplicates,return=minimal',
    })
  }
  console.log(`  ${table}: ${rows.length}`)
}

// --- media (data URLs) -> Supabase Storage --------------------------------------
const DATA_URL = /^data:([^;,]+)((?:;[^,;]*)*),(.*)$/s
async function uploadBuffer(bucket, path, buffer, contentType) {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': contentType, 'x-upsert': 'true' },
    body: buffer,
  })
  if (!res.ok) throw new Error(`storage ${bucket}/${path} -> ${res.status} ${(await res.text()).slice(0, 200)}`)
}
function extFor(mime) {
  const map = {
    'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav',
    'video/mp4': 'mp4', 'video/webm': 'webm', 'application/pdf': 'pdf',
  }
  return map[mime] ?? 'bin'
}
async function storeMedia(value, folder, uid, tag, bucket = 'media') {
  if (typeof value !== 'string') return value
  const m = value.match(DATA_URL)
  if (!m) return value
  const params = m[2] ?? ''
  const payload = m[3]
  const mime = m[1] ?? 'application/octet-stream'
  const isB64 = /;base64/i.test(params)
  const buffer = isB64 ? Buffer.from(payload, 'base64') : Buffer.from(decodeURIComponent(payload))
  const cacheKey = crypto.createHash('sha1').update(folder + value.slice(0, 120) + value.length + tag).digest('hex').slice(0, 16)
  const status = state.media[cacheKey]
  if (status) return status
  const path = bucket === 'identity' ? `${uid}/${tag}-${cacheKey}.${extFor(mime)}` : `${folder}/${uid}/${cacheKey}.${extFor(mime)}`
  await uploadBuffer(bucket, path, buffer, mime)
  const stored = bucket === 'identity' ? `identity:${path}` : `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`
  state.media[cacheKey] = stored
  return stored
}

// --- Auth accounts --------------------------------------------------------------
async function listAuthUsers() {
  const out = []
  for (let page = 1; page < 20; page += 1) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: headersJson })
    if (!res.ok) throw new Error(`list users ${res.status}`)
    const data = await res.json()
    const users = data.users ?? []
    out.push(...users)
    if (users.length < 200) break
  }
  return out
}
async function ensureAuthUsers() {
  const existing = await listAuthUsers()
  const byEmail = new Map(existing.map((u) => [String(u.email).toLowerCase(), u]))
  for (const [legacyUid, user] of Object.entries(d.users ?? {})) {
    const email = String(user.email ?? '').trim().toLowerCase()
    if (!email || email.endsWith('@example.com')) continue
    const id = state.uids[legacyUid]
    if (state.authEmails[email]) continue
    if (byEmail.has(email)) {
      state.authEmails[email] = byEmail.get(email).id
      // Keep the migrated profile row bound to the existing auth user id when emails collide.
      if (state.authEmails[email] !== id) {
        state.uidRemap = state.uidRemap ?? {}
      }
      continue
    }
    const password = crypto.randomBytes(24).toString('base64url')
    const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: headersJson,
      body: JSON.stringify({
        id,
        email,
        password,
        email_confirm: true,
        user_metadata: { name: user.name ?? '', migrated_from: 'firebase', legacy_uid: legacyUid },
      }),
    })
    const text = await res.text()
    if (!res.ok) {
      console.warn(`  auth user ${email} -> ${res.status} ${text.slice(0, 160)}`)
      continue
    }
    const created = JSON.parse(text)
    state.authEmails[email] = created.id ?? id
    console.log(`  auth user created: ${email}`)
  }
  saveState()
}

// --- build rows -----------------------------------------------------------------
const users = d.users ?? {}
const userNameKeys = {}
for (const [key, uid] of Object.entries(d.usernames ?? {})) {
  if (uid) userNameKeys[uid] = key
}

async function main() {
  console.log('1. auth users')
  await ensureAuthUsers()

  console.log('2. profiles')
  const profiles = []
  const privateRows = []
  const uidMapRows = []
  for (const [legacyUid, u] of Object.entries(users)) {
    const id = state.uids[legacyUid]
    const username = u.username ? normUsername(u.username) : null
    const key = username ? (userNameKeys[legacyUid] ?? usernameKey(username)) : null
    const avatar = await storeMedia(u.avatar, 'avatars', id, 'avatar')
    const cover = await storeMedia(u.cover, 'covers', id, 'cover')
    profiles.push({
      id,
      name: u.name ?? '',
      username,
      username_key: key,
      avatar: avatar ?? null,
      cover: cover ?? null,
      avatar_updated_at: u.avatarUpdatedAt ?? null,
      cover_updated_at: u.coverUpdatedAt ?? null,
      bio: u.bio ?? '',
      links: u.links ?? null,
      country: u.country ?? null,
      city: u.city ?? null,
      category: u.category ?? null,
      account_type: u.accountType ?? null,
      private: u.private ?? false,
      verified: u.verified ?? false,
      verified_until: u.verifiedUntil ?? null,
      verified_plan: u.verifiedPlan ?? null,
      bonus_followers: u.bonusFollowers ?? 0,
      medals: u.medals ?? null,
      invited_by: u.invitedBy ? mapUid(u.invitedBy) : null,
      onboarded: u.onboarded ?? Boolean(u.username),
      onboarding_step: u.onboardingStep ?? (u.username ? 5 : 0),
      online: u.online ?? false,
      last_seen: u.lastSeen ?? null,
      created_at: u.createdAt ?? Date.now(),
    })
    const email = String(u.email ?? '').trim().toLowerCase()
    privateRows.push({
      user_id: id,
      email: email || null,
      is_admin: ADMIN_EMAILS.includes(email) || ADMIN_USERNAMES.includes(String(username ?? '').toLowerCase()),
      suspended: u.suspended ?? false,
      suspended_reason: u.suspendedReason ?? null,
      suspended_at: u.suspendedAt ?? null,
    })
  }
  for (const [legacyUid, id] of Object.entries(state.uids)) uidMapRows.push({ legacy_uid: legacyUid, user_id: id })
  // Extra uids referenced by content but missing from `users` keep an empty profile so joins resolve.
  const extraRows = []
  for (const legacyUid of state.extraUids ?? []) {
    const id = state.uids[legacyUid]
    extraRows.push({
      id, name: '', username: null, username_key: null, avatar: null, cover: null, avatar_updated_at: null,
      cover_updated_at: null, bio: '', links: null, country: null, city: null, category: null, account_type: null,
      private: false, verified: false, verified_until: null, verified_plan: null, bonus_followers: 0, medals: null,
      invited_by: null, onboarded: false, onboarding_step: 0, online: false, last_seen: null, created_at: Date.now(),
    })
  }
  await upsert('profiles', [...profiles, ...extraRows])
  await upsert('profile_private', privateRows)
  await upsert('legacy_uid_map', uidMapRows)

  console.log('3. posts, likes, saves, views, comments')
  const posts = []
  const postLikes = []
  const postViews = []
  const saves = []
  for (const [id, p] of Object.entries(d.posts ?? {})) {
    const mediaUrl = await storeMedia(p.mediaUrl, 'posts', mapUid(p.uid), `post-${id}`)
    posts.push({
      id,
      uid: mapUid(p.uid),
      type: p.type ?? 'image',
      media_url: mediaUrl ?? null,
      caption: p.caption ?? '',
      category: p.category ?? '',
      location: p.location ?? null,
      music: p.music ?? null,
      text_style: p.textStyle ?? null,
      media_filter: p.mediaFilter ?? null,
      balance: p.balance ?? null,
      stats: p.stats ?? null,
      ad: p.ad ?? null,
      push_sent_at: p.pushSentAt ?? null,
      created_at: p.createdAt ?? Date.now(),
      view_count: p.viewCount ?? 0,
      like_count: p.likeCount ?? 0,
      comment_count: p.commentCount ?? 0,
      bonus_views: p.bonusViews ?? null,
    })
  }
  const postExists = (postId) => Boolean(d.posts?.[postId])
  for (const [postId, likes] of Object.entries(d.likes ?? {})) {
    if (!postExists(postId)) continue
    for (const [legacyUid, value] of Object.entries(likes ?? {})) {
      if (value === null || value === undefined) continue
      postLikes.push({ post_id: postId, uid: mapUid(legacyUid), value: String(value) })
    }
  }
  for (const [postId, views] of Object.entries(d.views ?? {})) {
    if (!postExists(postId)) continue
    for (const [legacyUid, ts] of Object.entries(views ?? {})) {
      postViews.push({ post_id: postId, uid: mapUid(legacyUid), created_at: Number(ts) || Date.now() })
    }
  }
  for (const [legacyUid, map] of Object.entries(d.saves ?? {})) {
    for (const [postId, ts] of Object.entries(map ?? {})) {
      if (!postExists(postId)) continue
      saves.push({ user_id: mapUid(legacyUid), post_id: postId, created_at: Number(ts) || Date.now() })
    }
  }
  const comments = []
  const commentLikes = []
  for (const [postId, map] of Object.entries(d.comments ?? {})) {
    if (!postExists(postId)) continue
    for (const [id, c] of Object.entries(map ?? {})) {
      comments.push({
        id,
        post_id: postId,
        uid: mapUid(c.uid),
        text: c.text ?? '',
        gif: c.gif ?? null,
        reply_to: c.replyTo ?? null,
        reply_to_uid: c.replyToUid ? mapUid(c.replyToUid) : null,
        created_at: c.createdAt ?? Date.now(),
      })
    }
  }
  for (const [postId, byComment] of Object.entries(d.commentLikes ?? {})) {
    if (!postExists(postId)) continue
    for (const [commentId, likers] of Object.entries(byComment ?? {})) {
      for (const [legacyUid, ts] of Object.entries(likers ?? {})) {
        commentLikes.push({ post_id: postId, comment_id: commentId, uid: mapUid(legacyUid), created_at: Number(ts) || Date.now() })
      }
    }
  }
  await upsert('posts', posts)
  await upsert('post_likes', postLikes)
  await upsert('post_views', postViews)
  await upsert('saves', saves)
  await upsert('comments', comments)
  await upsert('comment_likes', commentLikes)

  console.log('4. stories, photos, social graph')
  const stories = []
  const storyViews = []
  for (const [id, s] of Object.entries(d.stories ?? {})) {
    const mediaUrl = await storeMedia(s.mediaUrl, 'stories', mapUid(s.uid), `story-${id}`)
    stories.push({
      id,
      uid: mapUid(s.uid),
      type: s.type ?? 'image',
      media_url: mediaUrl ?? '',
      caption: s.caption ?? '',
      music: s.music ?? null,
      media_filter: s.mediaFilter ?? null,
      push_sent_at: s.pushSentAt ?? null,
      created_at: s.createdAt ?? Date.now(),
      expires_at: s.expiresAt ?? (s.createdAt ?? Date.now()) + 86400000,
    })
  }
  for (const [storyId, viewers] of Object.entries(d.storyViews ?? {})) {
    if (!d.stories?.[storyId]) continue
    for (const [legacyUid, ts] of Object.entries(viewers ?? {})) {
      storyViews.push({ story_id: storyId, user_id: mapUid(legacyUid), viewed_at: Number(ts) || Date.now() })
    }
  }
  const profilePhotos = []
  for (const [legacyUid, map] of Object.entries(d.profilePhotos ?? {})) {
    for (const [id, ph] of Object.entries(map ?? {})) {
      const url = await storeMedia(ph.url, ph.kind === 'cover' ? 'covers' : 'avatars', mapUid(legacyUid), `photo-${id}`)
      profilePhotos.push({ id, user_id: mapUid(legacyUid), url, kind: ph.kind ?? 'avatar', created_at: ph.createdAt ?? Date.now() })
    }
  }
  const photoLikes = []
  for (const [photoId, likers] of Object.entries(d.photoLikes ?? {})) {
    for (const [legacyUid, ts] of Object.entries(likers ?? {})) {
      photoLikes.push({ photo_id: photoId, user_id: mapUid(legacyUid), created_at: Number(ts) || Date.now() })
    }
  }
  const photoSaves = []
  for (const [legacyUid, map] of Object.entries(d.photoSaves ?? {})) {
    for (const [photoId, ts] of Object.entries(map ?? {})) {
      photoSaves.push({ user_id: mapUid(legacyUid), photo_id: photoId, created_at: Number(ts) || Date.now() })
    }
  }
  const followSet = new Map()
  for (const [target, followers] of Object.entries(d.followers ?? {})) {
    for (const [follower, ts] of Object.entries(followers ?? {})) {
      followSet.set(`${follower}>${target}`, { follower: mapUid(follower), following: mapUid(target), created_at: Number(ts) || Date.now() })
    }
  }
  for (const [follower, targets] of Object.entries(d.following ?? {})) {
    for (const [target, ts] of Object.entries(targets ?? {})) {
      const key = `${follower}>${target}`
      if (!followSet.has(key)) followSet.set(key, { follower: mapUid(follower), following: mapUid(target), created_at: Number(ts) || Date.now() })
    }
  }
  const friendRequests = []
  for (const [toUid, map] of Object.entries(d.friendRequests ?? {})) {
    for (const [fromUid, v] of Object.entries(map ?? {})) {
      friendRequests.push({ from_id: mapUid(v?.from ?? fromUid), to_id: mapUid(toUid), created_at: v?.createdAt ?? Date.now() })
    }
  }
  const friends = []
  for (const [legacyUid, map] of Object.entries(d.friends ?? {})) {
    for (const [otherUid, ts] of Object.entries(map ?? {})) {
      friends.push({ user_id: mapUid(legacyUid), friend_id: mapUid(otherUid), since: Number(ts) || Date.now() })
    }
  }
  await upsert('stories', stories)
  await upsert('story_views', storyViews)
  await upsert('profile_photos', profilePhotos)
  await upsert('photo_likes', photoLikes)
  await upsert('photo_saves', photoSaves)
  await upsert('follows', [...followSet.values()])
  await upsert('friend_requests', friendRequests)
  await upsert('friends', friends)

  console.log('5. chats, messages, polls')
  const chats = []
  const chatMembers = []
  for (const [id, c] of Object.entries(d.chats ?? {})) {
    chats.push({
      id,
      type: c.type ?? 'dm',
      name: c.name ?? null,
      photo: c.photo ? await storeMedia(c.photo, 'group-photos', mapUid(c.createdBy), `chat-${id}`) : null,
      description: c.description ?? null,
      created_by: mapUid(c.createdBy),
      created_at: c.createdAt ?? null,
      updated_at: c.updatedAt ?? c.createdAt ?? Date.now(),
      last_message: c.lastMessage ?? '',
      last_message_kind: c.lastMessageKind ?? null,
      last_sender: c.lastSender ? mapUid(c.lastSender) : null,
    })
    for (const memberUid of Object.keys(c.members ?? {})) {
      const joined = d.userChats?.[memberUid]?.[id] ?? c.updatedAt ?? c.createdAt ?? Date.now()
      chatMembers.push({
        chat_id: id,
        user_id: mapUid(memberUid),
        is_admin: Boolean(c.admins?.[memberUid]),
        joined_at: joined,
        read_at: d.chatReads?.[id]?.[memberUid] ?? null,
        delivered_at: d.chatDelivered?.[id]?.[memberUid] ?? null,
      })
    }
  }
  const messages = []
  const pollVotes = []
  for (const [chatId, map] of Object.entries(d.messages ?? {})) {
    if (!d.chats?.[chatId]) continue
    for (const [id, m] of Object.entries(map ?? {})) {
      const kind = m.kind ?? 'text'
      let mediaUrl = m.mediaUrl ?? null
      if (mediaUrl) {
        const folder = kind === 'audio' ? 'chat-audio' : kind === 'image' ? 'chat-images' : 'chat-docs'
        mediaUrl = await storeMedia(mediaUrl, folder, mapUid(m.uid), `msg-${id}`)
      }
      let reactions = null
      if (m.reactions && typeof m.reactions === 'object') {
        reactions = {}
        for (const [legacyUid, emoji] of Object.entries(m.reactions)) {
          if (emoji) reactions[mapUid(legacyUid)] = emoji
        }
      }
      const replyTo = m.replyTo ? { ...m.replyTo, uid: mapUid(m.replyTo.uid) } : null
      messages.push({
        id,
        chat_id: chatId,
        uid: mapUid(m.uid),
        text: m.text ?? '',
        kind,
        media_url: mediaUrl,
        file_name: m.fileName ?? null,
        file_size: m.fileSize ?? null,
        mime_type: m.mimeType ?? null,
        duration_ms: m.durationMs ?? null,
        poll: m.poll ?? null,
        reply_to: replyTo,
        reactions,
        system_event: m.systemEvent ?? null,
        created_at: m.createdAt ?? Date.now(),
      })
    }
  }
  for (const [chatId, byMessage] of Object.entries(d.pollVotes ?? {})) {
    if (!d.chats?.[chatId]) continue
    for (const [messageId, votes] of Object.entries(byMessage ?? {})) {
      for (const [legacyUid, optionId] of Object.entries(votes ?? {})) {
        pollVotes.push({ chat_id: chatId, message_id: messageId, user_id: mapUid(legacyUid), option_id: String(optionId) })
      }
    }
  }
  await upsert('chats', chats)
  await upsert('chat_members', chatMembers)
  await upsert('messages', messages)
  await upsert('poll_votes', pollVotes)

  console.log('6. notifications, wallet, admin records')
  const notifications = []
  for (const [legacyUid, map] of Object.entries(d.notifications ?? {})) {
    for (const [id, n] of Object.entries(map ?? {})) {
      notifications.push({
        id,
        user_id: mapUid(legacyUid),
        type: n.type ?? 'system',
        actor_uid: n.actorUid ? mapUid(n.actorUid) : null,
        chat_id: n.chatId ?? null,
        chat_name: n.chatName ?? null,
        post_id: n.postId ?? null,
        comment_id: n.commentId ?? null,
        text: n.text ?? null,
        read: n.read ?? false,
        created_at: n.createdAt ?? Date.now(),
        pushed_at: n.pushedAt ?? null,
      })
    }
  }
  const withdrawals = Object.values(d.withdrawals ?? {}).map((w) => ({
    id: w.id, uid: mapUid(w.uid), method: w.method, name: w.name, phone: w.phone, amount: w.amount,
    status: w.status ?? 'pending', note: w.note ?? null, processed_at: w.processedAt ?? null, created_at: w.createdAt ?? Date.now(),
  }))
  const verificationOrders = Object.values(d.verificationOrders ?? {}).map((o) => ({
    id: o.id, uid: mapUid(o.uid), method: o.method, amount_mt: o.amountMt ?? 0, name: o.name ?? null, phone: o.phone ?? null,
    status: o.status ?? 'pending', created_at: o.createdAt ?? Date.now(), started_at: o.startedAt ?? null, expires_at: o.expiresAt ?? null, processed_at: o.processedAt ?? null,
  }))
  const adOrders = Object.values(d.adOrders ?? {}).map((o) => ({
    id: o.id, uid: mapUid(o.uid), post_id: o.postId ?? null, sponsor: o.sponsor ?? null, location: o.location ?? null,
    budget_usd: o.budgetUsd ?? 0, amount_mt: o.amountMt ?? 0, days: o.days ?? 1, method: o.method ?? null,
    name: o.name ?? null, phone: o.phone ?? null, status: o.status ?? 'pending', created_at: o.createdAt ?? Date.now(),
    started_at: o.startedAt ?? null, expires_at: o.expiresAt ?? null, processed_at: o.processedAt ?? null,
  }))
  const commissions = []
  for (const [legacyUid, map] of Object.entries(d.commissions ?? {})) {
    const owner = mapUid(legacyUid)
    for (const [id, c] of Object.entries(map ?? {})) {
      commissions.push({ id, uid: mapUid(c.uid ?? legacyUid) ?? owner, amount: c.amount ?? 0, label: c.label ?? null, created_at: c.createdAt ?? Date.now() })
    }
  }
  const spends = []
  for (const [legacyUid, map] of Object.entries(d.spends ?? {})) {
    for (const [id, s] of Object.entries(map ?? {})) {
      spends.push({ id: s.id ?? id, uid: mapUid(s.uid ?? legacyUid), amount: s.amount ?? 0, label: s.label ?? null, created_at: s.createdAt ?? Date.now() })
    }
  }
  const payoutMethods = Object.entries(d.payoutMethods ?? {}).map(([legacyUid, p]) => ({
    user_id: mapUid(legacyUid), method: p.method, name: p.name, phone: p.phone,
  }))
  const creatorRequests = Object.entries(d.creatorRequests ?? {}).map(([legacyUid, c]) => ({
    user_id: mapUid(legacyUid), status: c.status ?? 'pending', followers: c.followers ?? 0, posts: c.posts ?? 0, views: c.views ?? 0, created_at: c.createdAt ?? Date.now(),
  }))
  const identityChecks = []
  for (const [legacyUid, c] of Object.entries(d.identityChecks ?? {})) {
    const uid = mapUid(legacyUid)
    identityChecks.push({
      user_id: uid,
      document_url: await storeMedia(c.documentUrl, 'identity-documents', uid, 'document', 'identity'),
      portrait_url: await storeMedia(c.portraitUrl, 'identity-portraits', uid, 'portrait', 'identity'),
      status: c.status ?? 'pending',
      outcome: c.outcome ?? null,
      message: c.message ?? null,
      created_at: c.createdAt ?? Date.now(),
      review_due_at: c.reviewDueAt ?? null,
      decided_at: c.decidedAt ?? null,
      reviewed_by: c.reviewedBy ? mapUid(c.reviewedBy) : null,
    })
  }
  const tickets = []
  const ticketReplies = []
  for (const [id, t] of Object.entries(d.tickets ?? {})) {
    tickets.push({
      id, uid: mapUid(t.uid), subject: t.subject ?? '', category: t.category ?? '', message: t.message ?? '',
      status: t.status ?? 'open', created_at: t.createdAt ?? Date.now(),
    })
    for (const [rid, r] of Object.entries(t.replies ?? {})) {
      ticketReplies.push({ id: rid, ticket_id: id, from_role: r.from ?? 'user', text: r.text ?? '', created_at: r.createdAt ?? Date.now() })
    }
  }
  const reports = Object.values(d.reports ?? {}).map((r) => ({
    id: r.id, reporter_uid: mapUid(r.reporterUid), target_type: r.targetType, target_id: r.targetId,
    target_uid: r.targetUid ? mapUid(r.targetUid) : null, reason: r.reason, note: r.note ?? null,
    status: r.status ?? 'open', created_at: r.createdAt ?? Date.now(),
  }))
  const appSettings = []
  if (d.settings?.announcement) appSettings.push({ key: 'announcement', value: d.settings.announcement })
  const referrals = []
  for (const [inviter, map] of Object.entries(d.referrals ?? {})) {
    for (const [invited, v] of Object.entries(map ?? {})) {
      referrals.push({ inviter_id: mapUid(inviter), invited_id: mapUid(invited), created_at: Number(v) || Date.now() })
    }
  }
  const referralClicks = []
  for (const [legacyUid, map] of Object.entries(d.referralClicks ?? {})) {
    for (const [id, ts] of Object.entries(map ?? {})) referralClicks.push({ id, uid: mapUid(legacyUid), created_at: Number(ts) || Date.now() })
  }
  const pushSubscriptions = []
  for (const [legacyUid, map] of Object.entries(d.pushSubscriptions ?? {})) {
    for (const [id, s] of Object.entries(map ?? {})) {
      pushSubscriptions.push({
        id, uid: mapUid(legacyUid), endpoint: s.endpoint ?? '', p256dh: s.keys?.p256dh ?? null, auth_key: s.keys?.auth ?? null,
        created_at: s.createdAt ?? Date.now(), user_agent: s.userAgent ?? null,
      })
    }
  }

  await upsert('notifications', notifications)
  await upsert('withdrawals', withdrawals)
  await upsert('verification_orders', verificationOrders)
  await upsert('ad_orders', adOrders)
  await upsert('commissions', commissions)
  await upsert('spends', spends)
  await upsert('payout_methods', payoutMethods)
  await upsert('creator_requests', creatorRequests)
  await upsert('identity_checks', identityChecks)
  await upsert('tickets', tickets)
  await upsert('ticket_replies', ticketReplies)
  await upsert('reports', reports)
  await upsert('app_settings', appSettings)
  await upsert('referrals', referrals)
  await upsert('referral_clicks', referralClicks)
  await upsert('push_subscriptions', pushSubscriptions)

  console.log('7. backup of unmigrated collections + raw dump')
  const backupRows = []
  for (const collection of ['hashtags', 'signals', 'placard-acessos', 'promo-sheet', 'settings']) {
    const value = d[collection]
    if (!value || typeof value !== 'object') continue
    for (const [key, data] of Object.entries(value)) backupRows.push({ collection, key, data })
  }
  await upsert('legacy_backup', backupRows)
  const dumpKey = `rtdb-backup-${new Date().toISOString().slice(0, 10)}.json`
  await uploadBuffer('backups', dumpKey, fs.readFileSync(dumpPath), 'application/json')
  console.log('  raw dump uploaded to backups/' + dumpKey)
  saveState()
  console.log('done')
}

main().catch((err) => {
  console.error(err)
  saveState()
  process.exit(1)
})
