'use client'

import { getSupabase } from './supabase/client'
import { clearSavedAccounts } from './accounts'
import { COMMENT_GIFS } from './gif-library'
import { clearRtdbCache } from './hooks'
import { sendPresence } from './presence'
import { decodeStatsToken } from './stats-share'
import { requestPush } from './push-client'
import { WORLDAI_UID } from './worldai'
import { adOrderFromRow, type Row } from './db/mappers'
import {
  MIN_WITHDRAW_MT,
  MIN_PAYMENT_PROOF_LENGTH,
  EMOLA_PREFIXES,
  MPESA_PREFIXES,
  STORY_TTL_MS,
  VERIFY_DAYS,
  VERIFY_PRICE_MT,
  adPricing,
  extractMentions,
} from './constants'
import type {
  AccountType,
  ActiveAd,
  AdOrder,
  AppNotification,
  Chat,
  Comment,
  CreatorRequest,
  IdentityCheck,
  IdentityCheckOutcome,
  Message,
  MessageInput,
  MessageKind,
  PaymentMethod,
  Post,
  PostStats,
  PostTextStyle,
  StatKey,
  ProfilePhoto,
  Report,
  ReportTarget,
  StoryMusic,
  UserProfile,
  VerificationOrder,
  Withdrawal,
} from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const sb = () => getSupabase()
const newId = () => crypto.randomUUID()

const authError = (message: string, code: string) => Object.assign(new Error(message), { code })

const AUTH_CODES: Record<string, string> = {
  invalid_credentials: 'auth/invalid-credential',
  email_not_confirmed: 'auth/invalid-login-credentials',
  user_already_exists: 'auth/email-already-in-use',
  email_exists: 'auth/email-already-in-use',
  weak_password: 'auth/weak-password',
  email_address_invalid: 'auth/invalid-email',
  over_request_rate_limit: 'auth/too-many-requests',
  over_email_send_rate_limit: 'auth/too-many-requests',
}

function authFailure(error: { code?: string; message?: string } | null) {
  if (!error) return null
  const raw = (error.code ?? '').toLowerCase()
  const mapped = AUTH_CODES[raw] ?? `auth/${raw || 'unknown'}`
  return authError(error.message || 'Não foi possível concluir a operação.', mapped)
}

function raise(error: { message?: string; code?: string } | null, fallback = 'Ocorreu um erro.') {
  if (error) throw Object.assign(new Error(error.message || fallback), { code: error.code })
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string } & T
  if (!res.ok) throw Object.assign(new Error(data?.message || 'Ocorreu um erro.'), { code: data?.code })
  return data
}

export function normalizeUsername(v: string) {
  return v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 24)
}

/** The dot in handles like "example.zin" is stored as a dash, keeping the lookup key collision-free. */
export const usernameKey = (username: string) => normalizeUsername(username).replace(/\./g, '-')

/* ---------------- Auth ---------------- */

/** Creates the sign-in account. Name, username, wallet and photos are completed in onboarding. */
export async function registerAccount(input: { email: string; password: string; invitedBy?: string | null }) {
  const email = input.email.trim().toLowerCase()
  await postJson('/api/auth/register', { email, password: input.password, invitedBy: input.invitedBy ?? null })
  const { data, error } = await sb().auth.signInWithPassword({ email, password: input.password })
  const failure = authFailure(error)
  if (failure || !data.user) throw failure ?? new Error('Não foi possível iniciar sessão.')
  return data.user.id
}

export const setDisplayName = (name: string) => sb().auth.updateUser({ data: { name } }).then(() => undefined, () => undefined)

/* ---------------- Usernames ---------------- */

export function usernameIssue(username: string) {
  if (username.length < 3) return 'O nome de utilizador deve ter pelo menos 3 caracteres.'
  if (username.length > 24) return 'O nome de utilizador deve ter no máximo 24 caracteres.'
  if (!/^[a-z0-9._]+$/.test(username)) return 'Use apenas letras minúsculas, números, pontos e underscores.'
  if (/^[._]|[._]$/.test(username)) return 'Não pode começar nem terminar com ponto ou underscore.'
  if (/[._]{2,}/.test(username)) return 'Evite pontos ou underscores seguidos.'
  return null
}

export async function isUsernameAvailable(username: string, uid?: string) {
  const { data, error } = await sb().from('profiles').select('id').eq('username_key', usernameKey(username)).maybeSingle()
  if (error) raise(error)
  return !data || data.id === uid
}

/** Claims a username atomically and saves it on the profile. */
export async function claimUsername(uid: string, raw: string) {
  const username = normalizeUsername(raw)
  const issue = usernameIssue(username)
  if (issue) throw new Error(issue)
  const { error } = await sb().from('profiles').update({ username, username_key: usernameKey(username) }).eq('id', uid)
  if (error) {
    if (error.code === '23505') throw new Error('Este nome de utilizador já está em uso.')
    raise(error)
  }
  return username
}

export async function suggestUsernames(rawBase: string, uid?: string, max = 5) {
  const base = normalizeUsername(rawBase).replace(/^[._]+|[._]+$/g, '') || 'user'
  const year = new Date().getFullYear().toString().slice(2)
  const candidates: string[] = []
  const add = (value: string) => {
    const name = normalizeUsername(value).slice(0, 24).replace(/[._]+$/, '')
    if (name.length >= 3 && !candidates.includes(name)) candidates.push(name)
  }
  add(`${base}.mz`)
  add(`${base}.oficial`)
  add(`${base}${year}`)
  add(`${base}_${Math.floor(Math.random() * 90 + 10)}`)
  add(`${base}.${Math.floor(Math.random() * 900 + 100)}`)
  add(`${base}${Math.floor(Math.random() * 9000 + 1000)}`)
  add(`${base}_oficial`)
  add(`o.${base}`)
  const checked = await Promise.all(
    candidates.map(async (c) => ({ c, ok: await isUsernameAvailable(c, uid).catch(() => false) })),
  )
  return checked.filter((x) => x.ok).slice(0, max).map((x) => x.c)
}

/** Finds the account email behind an email address (handles are resolved server-side on sign-in). */
export async function emailForIdentifier(identifier: string) {
  const value = identifier.trim().toLowerCase()
  if (!value) throw authError('Escreva o seu email ou nome de utilizador.', 'auth/missing-identifier')
  if (!value.includes('@')) throw authError('Entre com o seu email ou nome de utilizador.', 'auth/missing-identifier')
  return value
}

export async function loginWithIdentifier(identifier: string, password: string) {
  const data = await postJson<{ access_token: string; refresh_token: string }>('/api/auth/login', {
    identifier: identifier.trim(),
    password,
  })
  const { error } = await sb().auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
  raise(authFailure(error))
}

/** Changes the password directly from a signed-in device, without an email code. */
export const changePassword = (password: string) =>
  authedJson<{ ok: boolean }>('/api/auth/change', { method: 'POST', body: { password } })

export const login = async (email: string, password: string) => {
  const { data, error } = await sb().auth.signInWithPassword({ email: email.trim(), password })
  const failure = authFailure(error)
  if (failure) throw failure
  return data
}

const RESET_IDENTIFIER_KEY = 'wc-reset-identifier'

export function rememberResetIdentifier(identifier: string) {
  try {
    sessionStorage.setItem(RESET_IDENTIFIER_KEY, identifier.trim())
  } catch {
    /* storage can be unavailable in private mode */
  }
}

export function lastResetIdentifier() {
  try {
    return sessionStorage.getItem(RESET_IDENTIFIER_KEY) ?? ''
  } catch {
    return ''
  }
}

export async function resetPassword(identifier: string) {
  rememberResetIdentifier(identifier)
  const data = await postJson<{ email: string; channel?: 'email' | 'push' }>('/api/auth/reset', { identifier: identifier.trim() })
  return { email: data.email, channel: data.channel ?? 'email' }
}

/**
 * Recovery links are created and delivered on the server so they always point at the
 * canonical site URL instead of Supabase falling back to its dashboard Site URL.
 */
export async function sendPasswordChangeEmail(email: string) {
  await resetPassword(email.trim().toLowerCase())
}

/** Signs in with the 6-digit code from the authenticator app instead of the password. */
export async function loginWithCode(identifier: string, code: string) {
  const data = await postJson<{ access_token: string; refresh_token: string }>('/api/auth/login-code', {
    identifier: identifier.trim(),
    code: code.replace(/\D/g, ''),
  })
  const { error } = await sb().auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
  raise(authFailure(error))
}

async function authedJson<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const send = async (forceRefresh: boolean) => {
    const session = forceRefresh ? (await sb().auth.refreshSession()).data.session : (await sb().auth.getSession()).data.session
    const token = session?.access_token
    if (!token) throw authError('A sessão expirou. Entre novamente.', 'auth/no-current-user')
    return fetch(url, {
      method: init?.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    })
  }
  let res = await send(false)
  if (res.status === 401) res = await send(true)
  const payload = (await res.json().catch(() => ({}))) as { message?: string; code?: string } & T
  if (!res.ok) throw Object.assign(new Error(payload?.message || 'Ocorreu um erro.'), { code: payload?.code })
  return payload
}

export const getTotpStatus = () => authedJson<{ enabled: boolean }>('/api/security/totp')

export const setupTotp = () =>
  authedJson<{ account: string; secret: string; otpauthUri: string; qr: string }>('/api/security/totp/setup', { method: 'POST', body: {} })

export const enableTotp = (code: string) =>
  authedJson<{ enabled: boolean }>('/api/security/totp/enable', { method: 'POST', body: { code: code.replace(/\D/g, '') } })

export const disableTotp = (code: string) =>
  authedJson<{ enabled: boolean }>('/api/security/totp/disable', { method: 'POST', body: { code: code.replace(/\D/g, '') } })

export async function sendVerificationEmail() {
  const { data, error } = await sb().auth.getUser()
  raise(authFailure(error))
  const user = data.user
  if (!user) throw authError('A sessão expirou. Entre novamente.', 'auth/no-current-user')
  if (user.email_confirmed_at) return
  const { error: resendError } = await sb().auth.resend({ type: 'signup', email: user.email! })
  raise(authFailure(resendError))
}

export async function logout() {
  await sendPresence(false).catch(() => undefined)
  await sb().auth.signOut()
  clearSavedAccounts()
  clearRtdbCache()
}

/** Ensures a profile exists for an account (used by the admin login). */
export async function ensureProfile(uid: string, email: string, name: string) {
  const { data } = await sb().from('profiles').select('id, name, username').eq('id', uid).maybeSingle()
  if (!data) {
    await sb().rpc('complete_onboarding').then(() => undefined, () => undefined)
    return
  }
  const username = normalizeUsername(email.split('@')[0]) || `user${uid.slice(0, 6)}`
  if (!data.username) await sb().from('profiles').update({ name, username, username_key: usernameKey(username) }).eq('id', uid)
}

/* ---------------- Profile ---------------- */

const PROFILE_COLUMNS: Record<string, string> = {
  name: 'name',
  username: 'username',
  avatar: 'avatar',
  cover: 'cover',
  avatarUpdatedAt: 'avatar_updated_at',
  coverUpdatedAt: 'cover_updated_at',
  bio: 'bio',
  links: 'links',
  country: 'country',
  city: 'city',
  category: 'category',
  private: 'private',
  accountType: 'account_type',
}

export async function saveProfile(uid: string, current: UserProfile, patch: Partial<UserProfile>) {
  const update: Record<string, unknown> = {}
  for (const [key, column] of Object.entries(PROFILE_COLUMNS)) {
    const value = (patch as Record<string, unknown>)[key]
    if (value === undefined || key === 'username' || key === 'avatarUpdatedAt' || key === 'coverUpdatedAt') continue
    update[column] = value
  }
  if (patch.accountType !== undefined && !['personal', 'professional'].includes(String(patch.accountType))) delete update.account_type
  if (patch.username !== undefined) {
    const username = normalizeUsername(patch.username)
    const issue = usernameIssue(username)
    if (issue) throw new Error(issue)
    if (username !== current.username) {
      update.username = username
      update.username_key = usernameKey(username)
    }
  }
  const now = Date.now()
  if (patch.avatar && patch.avatar !== current.avatar) {
    update.avatar_updated_at = now
    await addProfilePhoto(uid, { url: patch.avatar, kind: 'avatar', createdAt: now })
  }
  if (patch.cover && patch.cover !== current.cover) {
    update.cover_updated_at = now
    await addProfilePhoto(uid, { url: patch.cover, kind: 'cover', createdAt: now })
  }
  if (!Object.keys(update).length) return
  const { error } = await sb().from('profiles').update(update).eq('id', uid)
  if (error?.code === '23505') throw new Error('Este nome de utilizador já está em uso.')
  raise(error)
}

export const setAccountType = async (uid: string, accountType: AccountType) => {
  const { error } = await sb().from('profiles').update({ account_type: accountType }).eq('id', uid)
  raise(error)
}

export const setOnboardingStep = async (uid: string, step: number) => {
  const { error } = await sb().from('profiles').update({ onboarding_step: step }).eq('id', uid)
  raise(error)
}

/** Finishes onboarding and credits the inviter's referral commission exactly once. */
export async function completeOnboarding(_uid?: string) {
  const { error } = await sb().rpc('complete_onboarding')
  raise(error)
}

export async function savePayoutMethod(uid: string, input: { method: 'mpesa' | 'emola'; name: string; phone: string }) {
  const { error } = await sb().from('payout_methods').upsert({ user_id: uid, ...input }, { onConflict: 'user_id' })
  raise(error)
}

/* ---------------- Profile photos ---------------- */

export async function addProfilePhoto(uid: string, input: { url: string; kind: ProfilePhoto['kind']; createdAt?: number }) {
  const id = newId()
  const { error } = await sb()
    .from('profile_photos')
    .insert({ id, user_id: uid, url: input.url, kind: input.kind, created_at: input.createdAt ?? Date.now() })
  raise(error)
  return id
}

export const togglePhotoLike = async (uid: string, photoId: string, liked: boolean) => {
  const query = liked
    ? sb().from('photo_likes').delete().eq('photo_id', photoId).eq('user_id', uid)
    : sb().from('photo_likes').insert({ photo_id: photoId, user_id: uid, created_at: Date.now() })
  const { error } = await query
  raise(error)
}

export const togglePhotoSave = async (uid: string, photoId: string, saved: boolean) => {
  const query = saved
    ? sb().from('photo_saves').delete().eq('user_id', uid).eq('photo_id', photoId)
    : sb().from('photo_saves').insert({ user_id: uid, photo_id: photoId, created_at: Date.now() })
  const { error } = await query
  raise(error)
}

export async function toggleFollow(me: string, target: string, following: boolean) {
  if (me === target) return
  if (!following && (await blockRelation(me, target))) throw new Error('Não é possível seguir este contacto.')
  if (following) {
    const { error } = await sb().from('follows').delete().eq('follower', me).eq('following', target)
    raise(error)
    return
  }
  const { error } = await sb().from('follows').insert({ follower: me, following: target, created_at: Date.now() })
  if (error && error.code !== '23505') raise(error)
  await pushNotification(target, { type: 'follow', actorUid: me })
}

/* ---------------- Friends (personal accounts) ---------------- */

export const sendFriendRequest = async (me: string, target: string) => {
  if (await blockRelation(me, target)) throw new Error('Não é possível enviar pedido a este contacto.')
  // A pending request already exists when the primary key repeats; sending again is a no-op.
  const { error } = await sb().from('friend_requests').insert({ from_id: me, to_id: target, created_at: Date.now() })
  if (error && error.code !== '23505') raise(error)
}

export const cancelFriendRequest = async (me: string, target: string) => {
  const { error } = await sb().from('friend_requests').delete().eq('from_id', me).eq('to_id', target)
  raise(error)
}

export async function acceptFriendRequest(_me: string, fromUid: string) {
  const { error } = await sb().rpc('accept_friend_request', { p_from: fromUid })
  raise(error)
}

export const declineFriendRequest = async (me: string, fromUid: string) => {
  const { error } = await sb().from('friend_requests').delete().eq('from_id', fromUid).eq('to_id', me)
  raise(error)
}

export const removeFriend = async (_me: string, other: string) => {
  const { error } = await sb().rpc('remove_friend', { p_other: other })
  raise(error)
}

/* ---------------- Safety: blocks and reports ---------------- */

export const toggleBlock = async (me: string, target: string, block: boolean) => {
  if (!me || !target || me === target) return
  if (block) {
    const { error } = await sb().from('blocks').insert({ blocker: me, blocked: target, created_at: Date.now() })
    if (error && error.code !== '23505') raise(error)
    return
  }
  const { error } = await sb().from('blocks').delete().eq('blocker', me).eq('blocked', target)
  raise(error)
}

/** 'me' when I blocked the other account, 'them' when they blocked me, null when neither. */
export async function blockRelation(me: string, other: string): Promise<'me' | 'them' | null> {
  if (!me || !other || me === other) return null
  const { data, error } = await sb()
    .from('blocks')
    .select('blocker, blocked')
    .or(`and(blocker.eq.${me},blocked.eq.${other}),and(blocker.eq.${other},blocked.eq.${me})`)
  if (error) return null
  const rows = (data ?? []) as { blocker: string; blocked: string }[]
  if (rows.some((row) => row.blocker === me)) return 'me'
  if (rows.some((row) => row.blocker === other)) return 'them'
  return null
}

export async function createReport(input: {
  reporterUid: string
  targetType: ReportTarget
  targetId: string
  targetUid?: string
  reason: string
  note?: string
}) {
  const id = newId()
  const report: Report = {
    id,
    reporterUid: input.reporterUid,
    targetType: input.targetType,
    targetId: input.targetId,
    ...(input.targetUid ? { targetUid: input.targetUid } : {}),
    reason: input.reason,
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, 500) } : {}),
    status: 'open',
    createdAt: Date.now(),
  }
  const { error } = await sb().from('reports').insert({
    id,
    reporter_uid: report.reporterUid,
    target_type: report.targetType,
    target_id: report.targetId,
    target_uid: report.targetUid ?? null,
    reason: report.reason,
    note: report.note ?? null,
    status: 'open',
    created_at: report.createdAt,
  })
  raise(error)
  return id
}

/* ---------------- Notifications ---------------- */

export async function pushNotification(uid: string, input: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) {
  if (!uid) return
  const id = newId()
  const { error } = await sb().from('notifications').insert({
    id,
    user_id: uid,
    type: input.type,
    actor_uid: input.actorUid,
    chat_id: input.chatId ?? null,
    chat_name: input.chatName ?? null,
    post_id: input.postId ?? null,
    comment_id: input.commentId ?? null,
    text: input.text ?? null,
    read: false,
    created_at: Date.now(),
  })
  if (error) return
  void requestPush({ kind: 'notification', toUid: uid, notificationId: id })
}

/** Resolves @handles in free text to existing account UIDs (ignoring the actor). */
export async function resolveMentionUids(text: string, excludeUid?: string) {
  const handles = extractMentions(text)
  if (!handles.length) return []
  const keys = [...new Set(handles.map((handle) => usernameKey(handle)))]
  const { data, error } = await sb().from('profiles').select('id').in('username_key', keys)
  if (error) return []
  return [...new Set(((data ?? []) as Row[]).map((row) => row.id as string).filter((id) => Boolean(id) && id !== excludeUid))]
}

async function notifyMentions(text: string, actorUid: string, postId: string, commentId?: string) {
  const uids = await resolveMentionUids(text, actorUid).catch(() => [])
  await Promise.all(
    uids.map((uid) =>
      pushNotification(uid, {
        type: 'mention',
        actorUid,
        postId,
        ...(commentId ? { commentId } : {}),
        text: text.trim().slice(0, 120),
      }),
    ),
  )
}

export async function markNotificationsRead(uid: string, ids: string[]) {
  if (!uid || !ids.length) return
  const { error } = await sb().from('notifications').update({ read: true }).eq('user_id', uid).in('id', ids)
  raise(error)
}

export async function clearNotifications(uid: string) {
  await sb().from('notifications').delete().eq('user_id', uid)
}

export async function deleteNotification(uid: string, id: string) {
  await sb().from('notifications').delete().eq('user_id', uid).eq('id', id)
}

/* ---------------- Posts ---------------- */

export async function createPost(
  uid: string,
  input: {
    type: Post['type']
    mediaUrl?: string
    caption: string
    category?: string
    location?: string
    music?: StoryMusic | null
    textStyle?: PostTextStyle
    mediaFilter?: string
    balance?: { amount: number; method?: string }
    stats?: PostStats
  },
) {
  const id = newId()
  const location = input.location?.trim().slice(0, 60)
  const caption = input.caption.slice(0, 2200)
  const rawBalance = Number(input.balance?.amount)
  const balance =
    input.type === 'balance'
      ? {
          amount: Number.isFinite(rawBalance) ? Math.max(0, Math.round(rawBalance * 100) / 100) : 0,
          ...(input.balance?.method?.trim() ? { method: input.balance.method.trim().slice(0, 24) } : {}),
          publishedAt: Date.now(),
        }
      : undefined
  let stats: PostStats | undefined
  if (input.type === 'stats') {
    const keys: StatKey[] = ['views', 'likes', 'comments', 'followers', 'posts']
    const clean: PostStats = {}
    for (const key of keys) {
      if (!input.stats || !(key in input.stats)) continue
      const value = Number(input.stats[key])
      if (Number.isFinite(value)) clean[key] = Math.max(0, Math.round(value))
    }
    if (!Object.keys(clean).length) throw new Error('Escolha pelo menos uma estatística para publicar.')
    stats = clean
  }
  const { error } = await sb().from('posts').insert({
    id,
    uid,
    type: input.type,
    media_url: input.mediaUrl ?? null,
    caption,
    category: input.category ?? '',
    location: location || null,
    music: input.music ?? null,
    text_style: input.textStyle ?? null,
    media_filter: input.mediaFilter ?? null,
    balance: balance ?? null,
    stats: stats ?? null,
    created_at: Date.now(),
    view_count: 0,
    like_count: 0,
    comment_count: 0,
  })
  raise(error)
  if (caption.trim()) await notifyMentions(caption, uid, id).catch(() => {})
  void requestPush({ kind: 'publish', postId: id })
  return id
}

export async function deletePost(id: string) {
  const { error } = await sb().from('posts').delete().eq('id', id)
  raise(error)
}

/** Sets or clears the user's reaction; the database function validates the write and keeps the counter in sync. */
export async function setReaction(postId: string, _uid: string, current: string | null, next: string | null) {
  if (current === next) return
  const { error } = await sb().rpc('set_post_reaction', { p_post_id: postId, p_value: next ?? '' })
  raise(error)
}

export async function addComment(postId: string, uid: string, text: string, opts?: { replyTo?: string; gif?: string }) {
  const clean = text.trim().slice(0, 500)
  const gif = opts?.gif && COMMENT_GIFS.some((g) => g.src === opts.gif) ? opts.gif : undefined
  if (!clean && !gif) return
  const id = newId()
  const { data: post } = await sb().from('posts').select('uid').eq('id', postId).maybeSingle()
  if (post?.uid && post.uid !== uid && (await blockRelation(uid, String(post.uid)))) {
    throw new Error('Não pode comentar nesta publicação.')
  }

  let replyToUid: string | undefined
  if (opts?.replyTo) {
    const { data: parent } = await sb().from('comments').select('uid').eq('id', opts.replyTo).eq('post_id', postId).maybeSingle()
    if (parent?.uid && parent.uid !== uid) replyToUid = parent.uid
  }

  const comment: Omit<Comment, 'id'> = {
    uid,
    text: clean,
    ...(gif ? { gif } : {}),
    createdAt: Date.now(),
    ...(opts?.replyTo ? { replyTo: opts.replyTo } : {}),
    ...(replyToUid ? { replyToUid } : {}),
  }
  const { error } = await sb().from('comments').insert({
    id,
    post_id: postId,
    uid,
    text: comment.text,
    gif: comment.gif ?? null,
    reply_to: comment.replyTo ?? null,
    reply_to_uid: comment.replyToUid ?? null,
    created_at: comment.createdAt,
  })
  raise(error)

  const sharedStats = decodeStatsToken(clean)
  const excerpt = sharedStats ? 'Partilhou as estatísticas da conta' : clean ? clean.slice(0, 120) : 'Enviou um GIF'
  const notified = new Set<string>()
  if (replyToUid) {
    notified.add(replyToUid)
    await pushNotification(replyToUid, { type: 'comment_reply', actorUid: uid, postId, commentId: id, text: excerpt })
  }
  const mentioned = clean && !sharedStats ? await resolveMentionUids(clean, uid).catch(() => []) : []
  for (const target of mentioned) {
    if (notified.has(target) || target === WORLDAI_UID) continue
    notified.add(target)
    await pushNotification(target, { type: 'mention', actorUid: uid, postId, commentId: id, text: excerpt })
  }
  const authorUid = (post as Row | null)?.uid as string | undefined
  if (authorUid && authorUid !== uid && !notified.has(authorUid)) {
    await pushNotification(authorUid, { type: 'comment', actorUid: uid, postId, commentId: id, text: excerpt })
  }
  return id
}

export async function deleteComment(postId: string, commentId: string) {
  const { error } = await sb().from('comments').delete().eq('post_id', postId).eq('id', commentId)
  raise(error)
  await sb().from('comment_likes').delete().eq('post_id', postId).eq('comment_id', commentId)
}

/** Toggles a like on a comment and notifies its author when liked. */
export async function toggleCommentLike(
  postId: string,
  commentId: string,
  uid: string,
  currentlyLiked: boolean,
  authorUid?: string,
) {
  const { data, error } = await sb().rpc('toggle_comment_like', { p_post_id: postId, p_comment_id: commentId })
  raise(error)
  const liked = typeof data === 'boolean' ? data : !currentlyLiked
  if (liked && authorUid && authorUid !== uid) {
    await pushNotification(authorUid, { type: 'comment_like', actorUid: uid, postId, commentId })
  }
}

const viewedThisSession = new Set<string>()
export async function recordView(postId: string, uid: string) {
  const key = `${postId}:${uid}`
  if (viewedThisSession.has(key)) return
  viewedThisSession.add(key)
  const { error } = await sb()
    .from('post_views')
    .upsert({ post_id: postId, uid, created_at: Date.now() }, { onConflict: 'post_id,uid', ignoreDuplicates: true })
  if (error) viewedThisSession.delete(key)
}

/**
 * Claims the reward for finishing someone else's reel. The database enforces the rules
 * (never your own post, one reward per viewer per reel per day) and returns 0 when refused.
 */
export async function claimWatchReward(postId: string): Promise<number> {
  const { data, error } = await sb().rpc('claim_watch_reward', { p_post_id: postId })
  if (error) return 0
  const amount = Number(data ?? 0)
  return Number.isFinite(amount) && amount > 0 ? amount : 0
}

export const toggleSave = async (uid: string, postId: string, saved: boolean) => {
  const query = saved
    ? sb().from('saves').delete().eq('user_id', uid).eq('post_id', postId)
    : sb().from('saves').insert({ user_id: uid, post_id: postId, created_at: Date.now() })
  const { error } = await query
  raise(error)
}

/* ---------------- Stories ---------------- */

export async function createStory(
  uid: string,
  input: { type: 'image' | 'video' | 'music'; mediaUrl?: string; caption?: string; music?: StoryMusic | null; mediaFilter?: string },
) {
  if (input.type === 'music' && !input.music) throw new Error('Escolha uma música para publicar a história.')
  const id = newId()
  const now = Date.now()
  const { error } = await sb().from('stories').insert({
    id,
    uid,
    type: input.type,
    media_url: input.mediaUrl ?? '',
    caption: input.caption ?? '',
    music: input.music ?? null,
    media_filter: input.mediaFilter ?? null,
    created_at: now,
    expires_at: now + STORY_TTL_MS,
  })
  raise(error)
  void requestPush({ kind: 'story', storyId: id })
}

export const markStoryViewed = (storyId: string, uid: string) =>
  sb()
    .from('story_views')
    .upsert({ story_id: storyId, user_id: uid, viewed_at: Date.now() }, { onConflict: 'story_id,user_id' })
    .then(() => undefined, () => undefined)

/* ---------------- Chat ---------------- */

export const dmId = (a: string, b: string) => (a < b ? `dm_${a}_${b}` : `dm_${b}_${a}`)

export async function openDM(me: string, other: string) {
  if (me === other) return dmId(me, other)
  const relation = await blockRelation(me, other)
  if (relation === 'me') throw new Error('Desbloqueie este contacto para enviar mensagens.')
  if (relation === 'them') throw new Error('Não pode enviar mensagens a este contacto.')
  const { data, error } = await sb().rpc('open_dm', { p_other: other })
  raise(error)
  return (data as string) || dmId(me, other)
}

export async function createGroup(
  me: string,
  input: { name: string; description?: string; photo?: string },
  memberIds: string[],
) {
  const id = newId()
  const name = input.name.trim().slice(0, 60)
  if (!name) throw new Error('Dê um nome ao grupo.')
  const description = input.description?.trim().slice(0, 300) ?? ''
  const members = [...new Set([me, ...memberIds].filter(Boolean))]
  const { error } = await sb().rpc('create_group', {
    p_id: id,
    p_name: name,
    p_description: description,
    p_photo: input.photo ?? '',
    p_members: members,
  })
  raise(error)
  return id
}

/** Only the group's creator (admin) can change its name, photo or description. */
export async function updateGroupInfo(
  chatId: string,
  uid: string,
  patch: { name?: string; description?: string; photo?: string },
) {
  const { data, error } = await sb().from('chats').select('type, created_by').eq('id', chatId).maybeSingle()
  raise(error)
  if (!data) throw new Error('Grupo não encontrado.')
  if (data.type !== 'group' || data.created_by !== uid) throw new Error('Só o administrador pode editar o grupo.')
  const next: Record<string, string> = {}
  if (patch.name !== undefined) {
    const name = patch.name.trim().slice(0, 60)
    if (!name) throw new Error('O grupo precisa de um nome.')
    next.name = name
  }
  if (patch.description !== undefined) next.description = patch.description.trim().slice(0, 300)
  if (patch.photo !== undefined) next.photo = patch.photo
  if (!Object.keys(next).length) return
  const { error: updateError } = await sb().from('chats').update(next).eq('id', chatId)
  raise(updateError)
}

/** Adds the user to a group through its invite link. Returns false if already a member. */
export async function joinGroup(chatId: string, _uid: string, via: 'link' | 'search' = 'link') {
  const { data, error } = await sb().rpc('join_group', { p_chat: chatId, p_via: via })
  raise(error)
  return Boolean(data)
}

export async function leaveGroup(chatId: string, _uid: string) {
  const { error } = await sb().rpc('leave_group', { p_chat: chatId })
  raise(error)
}

/** Deletes the group and its messages. Only its creator (admin) may do this. */
export async function deleteGroup(chatId: string, uid: string) {
  const { data, error } = await sb().from('chats').select('created_by').eq('id', chatId).maybeSingle()
  raise(error)
  if (!data) return
  if (data.created_by !== uid) throw new Error('Só o administrador pode eliminar o grupo.')
  const { error: deleteError } = await sb().from('chats').delete().eq('id', chatId)
  raise(deleteError)
}

export const setMessageReaction = async (chatId: string, messageId: string, _uid: string, emoji: string | null) => {
  const { error } = await sb().rpc('set_message_reaction', { p_chat: chatId, p_message: messageId, p_emoji: emoji ?? '' })
  raise(error)
}

export function messagePreview(input: MessageInput): string {
  const kind: MessageKind = input.kind ?? 'text'
  const caption = (input.text ?? '').trim()
  if (decodeStatsToken(caption)) return 'Estatísticas partilhadas'
  if (kind === 'image') return (caption ? `Foto · ${caption}` : 'Foto').slice(0, 80)
  if (kind === 'audio') return 'Mensagem de voz'
  if (kind === 'document') return `Documento · ${input.fileName ?? 'ficheiro'}`.slice(0, 80)
  if (kind === 'poll') return `Sondagem · ${input.poll?.question ?? ''}`.slice(0, 80)
  if (kind === 'system') return caption.slice(0, 80)
  return caption.slice(0, 80)
}

export async function sendMessage(chatId: string, uid: string, input: string | MessageInput, members: string[]) {
  const data: MessageInput = typeof input === 'string' ? { text: input } : input
  const kind: MessageKind = data.kind ?? 'text'
  const text = (data.text ?? '').trim().slice(0, 2000)
  let poll: Message['poll']
  if (kind === 'poll') {
    const question = (data.poll?.question ?? '').trim().slice(0, 160)
    const options = (data.poll?.options ?? [])
      .map((o) => o.text.trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 4)
      .map((optionText, i) => ({ id: `o${i + 1}`, text: optionText }))
    if (!question || options.length < 2) throw new Error('A sondagem precisa de uma pergunta e pelo menos duas opções.')
    poll = { question, options }
  } else if (kind === 'text' && !text) {
    return
  } else if (kind !== 'text' && !data.mediaUrl) {
    return
  }
  const id = newId()
  const now = Date.now()
  const replyTo = data.replyTo
    ? {
        id: data.replyTo.id,
        uid: data.replyTo.uid,
        kind: data.replyTo.kind ?? 'text',
        text: data.replyTo.text.trim().slice(0, 160),
      }
    : undefined
  const preview = messagePreview({ ...data, kind, text, poll })
  const { data: chatRow } = await sb().from('chats').select('type, name').eq('id', chatId).maybeSingle()
  if ((chatRow as { type?: string } | null)?.type !== 'group') {
    const target = members.find((m) => Boolean(m) && m !== uid)
    if (target && (await blockRelation(uid, target))) throw new Error('Não pode enviar mensagens a este contacto.')
  }
  const { error } = await sb().from('messages').insert({
    id,
    chat_id: chatId,
    uid,
    text,
    kind,
    media_url: data.mediaUrl ?? null,
    file_name: data.fileName ? data.fileName.slice(0, 120) : null,
    file_size: data.fileSize ?? null,
    mime_type: data.mimeType ?? null,
    duration_ms: data.durationMs ?? null,
    poll: poll ?? null,
    reply_to: replyTo ?? null,
    created_at: now,
  })
  raise(error)
  const chat = chatRow as { type?: string; name?: string } | null
  const groupName = chat?.type === 'group' && chat.name ? chat.name.slice(0, 60) : null
  await Promise.all(
    members
      .filter((m) => Boolean(m) && m !== uid)
      .map((m) =>
        pushNotification(m, {
          type: 'message',
          actorUid: uid,
          chatId,
          ...(groupName ? { chatName: groupName } : {}),
          text: preview,
        }),
      ),
  ).catch(() => {})
  return id
}

export const votePoll = async (chatId: string, messageId: string, _uid: string, optionId: string) => {
  // The database validates membership and that the option belongs to the poll; a direct
  // upsert is rejected because signed-in users may only update the option column.
  const { error } = await sb().rpc('vote_poll', { p_chat: chatId, p_message: messageId, p_option: optionId })
  raise(error)
}

export const setTyping = (chatId: string, _uid: string, typing: boolean) => {
  void sb().rpc('set_typing', { p_chat: chatId, p_on: typing }).then(() => undefined, () => undefined)
}

export const setRecording = (chatId: string, _uid: string, recording: boolean) => {
  void sb().rpc('set_recording', { p_chat: chatId, p_on: recording }).then(() => undefined, () => undefined)
}

/** Marks the chat as read by this member, which also switches their sent messages to read ticks. */
export const markChatRead = (chatId: string, _uid: string) => {
  void sb().rpc('mark_chat_read', { p_chat: chatId }).then(() => undefined, () => undefined)
}

/** Marks messages from other members as delivered to this member's device. */
export const markChatDelivered = (chatId: string, _uid: string) => {
  void sb().rpc('mark_chat_delivered', { p_chat: chatId }).then(() => undefined, () => undefined)
}

/* ---------------- Wallet ---------------- */

export function validateWithdrawal(input: { method: string; name: string; phone: string; amount: number; available: number }) {
  const errors: Record<string, string> = {}
  if (!['mpesa', 'emola'].includes(input.method)) errors.method = 'Escolha M-Pesa ou e-Mola.'
  if (!/^[A-ZÀ-Ý ]{5,60}$/.test(input.name) || input.name.trim().split(/\s+/).length < 2)
    errors.name = 'Escreva o nome completo do beneficiário em MAIÚSCULAS.'
  if (!/^\d{9}$/.test(input.phone)) errors.phone = 'O número deve ter exatamente 9 dígitos.'
  else if (input.method === 'mpesa' && !MPESA_PREFIXES.includes(input.phone.slice(0, 2)))
    errors.phone = 'Números M-Pesa começam com 84 ou 85.'
  else if (input.method === 'emola' && !EMOLA_PREFIXES.includes(input.phone.slice(0, 2)))
    errors.phone = 'Números e-Mola começam com 86, 87 ou 88.'
  if (!Number.isFinite(input.amount) || input.amount < MIN_WITHDRAW_MT) errors.amount = `O saque mínimo é de ${MIN_WITHDRAW_MT} MT.`
  else if (input.amount > input.available) errors.amount = 'Saldo insuficiente para este valor.'
  return errors
}

export async function requestWithdrawal(uid: string, input: Pick<Withdrawal, 'method' | 'name' | 'phone' | 'amount'>) {
  const id = newId()
  const { error } = await sb().from('withdrawals').insert({
    id,
    uid,
    method: input.method,
    name: input.name,
    phone: input.phone,
    amount: Math.floor(input.amount),
    status: 'pending',
    created_at: Date.now(),
  })
  raise(error)
  await sb()
    .from('payout_methods')
    .upsert({ user_id: uid, method: input.method, name: input.name, phone: input.phone }, { onConflict: 'user_id' })
  return id
}

/* ---------------- Payments: verification & ads ---------------- */

export function validateMobileMoney(input: { method: string; name: string; phone: string }) {
  const errors: Record<string, string> = {}
  if (!['mpesa', 'emola'].includes(input.method)) errors.method = 'Escolha M-Pesa ou e-Mola.'
  if (!/^[A-ZÀ-Ý ]{5,60}$/.test(input.name) || input.name.trim().split(/\s+/).length < 2)
    errors.name = 'Escreva o nome completo do beneficiário em MAIÚSCULAS.'
  if (!/^\d{9}$/.test(input.phone)) errors.phone = 'O número deve ter exatamente 9 dígitos.'
  else if (input.method === 'mpesa' && !MPESA_PREFIXES.includes(input.phone.slice(0, 2)))
    errors.phone = 'Números M-Pesa começam com 84 ou 85.'
  else if (input.method === 'emola' && !EMOLA_PREFIXES.includes(input.phone.slice(0, 2)))
    errors.phone = 'Números e-Mola começam com 86, 87 ou 88.'
  return errors
}

export function validatePaymentProof(proof: string) {
  const clean = proof.trim()
  if (clean.length < MIN_PAYMENT_PROOF_LENGTH)
    return `Cole a mensagem de confirmação completa (mínimo ${MIN_PAYMENT_PROOF_LENGTH} caracteres).`
  if (clean.length > 2000) return 'A mensagem de confirmação é demasiado longa.'
  if (!/\d/.test(clean)) return 'A mensagem deve incluir os dados da transferência (valor, código ou número).'
  return null
}

export async function purchaseVerification(
  uid: string,
  input: { method: PaymentMethod; available: number; name?: string; phone?: string; paymentProof?: string },
) {
  const now = Date.now()
  if (input.method === 'wallet') {
    if (input.available < VERIFY_PRICE_MT) throw new Error('Saldo insuficiente na carteira.')
    const { data, error } = await sb().rpc('purchase_verification_wallet')
    raise(error)
    const result = (data ?? {}) as { status?: string; expiresAt?: number }
    return { status: 'active' as const, expiresAt: Number(result.expiresAt ?? now + VERIFY_DAYS * DAY_MS) }
  }
  const errs = validateMobileMoney({ method: input.method, name: input.name ?? '', phone: input.phone ?? '' })
  const proofIssue = validatePaymentProof(input.paymentProof ?? '')
  const first = Object.values(errs)[0] ?? proofIssue
  if (first) throw new Error(first)
  const id = newId()
  const { error } = await sb().from('verification_orders').insert({
    id,
    uid,
    method: input.method,
    amount_mt: VERIFY_PRICE_MT,
    name: input.name?.trim().toUpperCase(),
    phone: input.phone,
    payment_proof: input.paymentProof?.trim().slice(0, 2000),
    status: 'pending',
    created_at: now,
  })
  raise(error)
  return { status: 'pending' as const, orderId: id }
}

export async function boostPost(
  uid: string,
  postId: string,
  input: {
    budgetUsd: number
    sponsor: string
    location?: string
    method: PaymentMethod
    available: number
    name?: string
    phone?: string
    paymentProof?: string
  },
) {
  const { usd, amountMt, days } = adPricing(input.budgetUsd)
  const sponsor = input.sponsor.trim().slice(0, 40) || 'Anunciante'
  const location = input.location?.trim().slice(0, 60) || undefined
  const now = Date.now()
  if (input.method === 'wallet') {
    if (input.available < amountMt) throw new Error('Saldo insuficiente na carteira.')
    const { data, error } = await sb().rpc('boost_post_wallet', {
      p_post_id: postId,
      p_budget_usd: usd,
      p_sponsor: sponsor,
      p_location: location ?? null,
    })
    raise(error)
    return adOrderFromRow((data ?? {}) as Row)
  }
  const errs = validateMobileMoney({ method: input.method, name: input.name ?? '', phone: input.phone ?? '' })
  const proofIssue = validatePaymentProof(input.paymentProof ?? '')
  const first = Object.values(errs)[0] ?? proofIssue
  if (first) throw new Error(first)
  const id = newId()
  const proof = input.paymentProof?.trim().slice(0, 2000)
  const order: AdOrder = {
    id,
    uid,
    postId,
    sponsor,
    ...(location ? { location } : {}),
    budgetUsd: usd,
    amountMt,
    days,
    method: input.method,
    name: input.name?.trim().toUpperCase(),
    phone: input.phone,
    ...(proof ? { paymentProof: proof } : {}),
    status: 'pending',
    createdAt: now,
  }
  const { error } = await sb().from('ad_orders').insert({
    id,
    uid,
    post_id: postId,
    sponsor,
    location: location ?? null,
    budget_usd: usd,
    amount_mt: amountMt,
    days,
    method: input.method,
    name: order.name ?? null,
    phone: input.phone ?? null,
    payment_proof: proof ?? null,
    status: 'pending',
    created_at: now,
  })
  raise(error)
  return order
}

/* ---------------- Referrals & creator programme ---------------- */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const recordReferralClick = async (uid: string) => {
  let target = uid
  if (!UUID_RE.test(uid)) {
    const { data } = await sb().from('legacy_uid_map').select('user_id').eq('legacy_uid', uid).maybeSingle()
    if (!data?.user_id) return
    target = data.user_id
  }
  await sb().from('referral_clicks').insert({ id: newId(), uid: target, created_at: Date.now() })
}

export async function requestCreatorMonetization(
  _uid: string,
  stats: { followers: number; posts: number; views: number },
) {
  const { error } = await sb().rpc('request_creator_monetization', {
    p_followers: stats.followers,
    p_posts: stats.posts,
    p_views: stats.views,
  })
  raise(error)
}

/* ---------------- Support ---------------- */

export async function createTicket(uid: string, input: { subject: string; category: string; message: string }) {
  const id = newId()
  const { error } = await sb().from('tickets').insert({
    id,
    uid,
    subject: input.subject.trim().slice(0, 120),
    category: input.category,
    message: input.message.trim().slice(0, 2000),
    status: 'open',
    created_at: Date.now(),
  })
  raise(error)
  return id
}

export async function replyTicket(ticketId: string, from: 'user' | 'admin', text: string) {
  const clean = text.trim().slice(0, 2000)
  if (!clean) return
  const id = newId()
  const { error } = await sb().from('ticket_replies').insert({
    id,
    ticket_id: ticketId,
    from_role: from,
    text: clean,
    created_at: Date.now(),
  })
  raise(error)
  const { error: statusError } = await sb().from('tickets').update({ status: from === 'admin' ? 'answered' : 'open' }).eq('id', ticketId)
  raise(statusError)
}

/* ---------------- Admin ---------------- */

export const adminUpdateUser = async (
  uid: string,
  patch: { verified?: boolean; bonusFollowers?: number; medals?: Record<string, boolean> },
) => {
  const { error } = await sb().rpc('admin_update_user', {
    p_uid: uid,
    p_verified: patch.verified ?? null,
    p_bonus_followers: patch.bonusFollowers ?? null,
    p_medals: patch.medals ?? null,
  })
  raise(error)
}

export const adminBoostPost = async (postId: string, bonusViews: number) => {
  const { error } = await sb().rpc('admin_boost_post', { p_post_id: postId, p_bonus_views: bonusViews })
  raise(error)
}

export const adminDeletePost = (postId: string) => deletePost(postId)

export const adminGrantBonus = async (uid: string, amount: number, label = 'Bónus da administração') => {
  const { error } = await sb().rpc('admin_grant_bonus', {
    p_uid: uid,
    p_amount: Math.max(1, Math.round(amount)),
    p_label: label,
  })
  raise(error)
}

export const adminSetAnnouncement = async (text: string) => {
  const clean = text.trim().slice(0, 200)
  if (clean) {
    const { error } = await sb()
      .from('app_settings')
      .upsert({ key: 'announcement', value: { text: clean, updatedAt: Date.now() } }, { onConflict: 'key' })
    raise(error)
    return
  }
  await sb().from('app_settings').delete().eq('key', 'announcement')
}

export const adminSetWithdrawal = async (id: string, status: Withdrawal['status'], note = '') => {
  const { error } = await sb().from('withdrawals').update({ status, note, processed_at: Date.now() }).eq('id', id)
  raise(error)
}

export const adminSetTicketStatus = async (id: string, status: 'open' | 'answered' | 'closed') => {
  const { error } = await sb().from('tickets').update({ status }).eq('id', id)
  raise(error)
}

export async function adminApproveVerification(order: VerificationOrder) {
  const { error } = await sb().rpc('admin_approve_verification', { p_order_id: order.id })
  raise(error)
}

export async function adminApproveAd(order: AdOrder) {
  const { error } = await sb().rpc('admin_approve_ad', { p_order_id: order.id })
  raise(error)
}

export const adminRejectOrder = async (
  collection: 'verificationOrders' | 'adOrders',
  id: string,
  reason = 'Pagamento não confirmado. Verifique a mensagem de confirmação e tente novamente.',
) => {
  const { error } = await sb().rpc('admin_reject_order', {
    p_kind: collection === 'verificationOrders' ? 'verification' : 'ad',
    p_order_id: id,
    p_reason: reason,
  })
  raise(error)
}

/** Permanently removes an account: data is purged and its sign-in is deleted by the admin API route. */
export const adminRemoveUser = (uid: string) =>
  authedJson<{ ok: boolean }>('/api/admin/remove-user', { method: 'POST', body: { uid } })

/** Admin-only: creates a one-time password recovery link to hand to someone directly. */
export const adminCreateRecoveryLink = (uid: string) =>
  authedJson<{ link: string; email: string }>('/api/admin/recovery-link', { method: 'POST', body: { uid } })

/** Publishes the one-time maintenance dialog shown to every account on its next visit. */
export const adminSetMaintenanceAlert = async (text: string) => {
  const clean = text.trim().slice(0, 400)
  if (!clean) {
    await sb().from('app_settings').delete().eq('key', 'maintenance_alert')
    return
  }
  const { error } = await sb()
    .from('app_settings')
    .upsert(
      { key: 'maintenance_alert', value: { id: newId(), text: clean, updatedAt: Date.now(), active: true } },
      { onConflict: 'key' },
    )
  raise(error)
}

export const adminResolveReport = async (id: string) => {
  const { error } = await sb().from('reports').update({ status: 'resolved' }).eq('id', id)
  raise(error)
}

export const adminSetCreatorRequest = async (uid: string, status: CreatorRequest['status']) => {
  const { error } = await sb().rpc('admin_set_creator_request', { p_uid: uid, p_status: status })
  raise(error)
}

/* ---------------- Suspension & identity review ---------------- */

export const IDENTITY_REVIEW_MS = 5 * 60 * 60 * 1000

export async function submitIdentityCheck(uid: string, input: { documentUrl: string; portraitUrl: string }) {
  const now = Date.now()
  const { error } = await sb().rpc('submit_identity_check', {
    p_document_url: input.documentUrl,
    p_portrait_url: input.portraitUrl,
  })
  raise(error)
  const check: IdentityCheck = {
    id: uid,
    uid,
    documentUrl: input.documentUrl,
    portraitUrl: input.portraitUrl,
    status: 'pending',
    createdAt: now,
    reviewDueAt: now + IDENTITY_REVIEW_MS,
  }
  return check
}

export const adminSetSuspended = async (uid: string, reason: string) => {
  const { error } = await sb().rpc('admin_set_suspended', { p_uid: uid, p_reason: reason })
  raise(error)
}

export const adminClearSuspension = async (uid: string) => {
  const { error } = await sb().rpc('admin_clear_suspension', { p_uid: uid })
  raise(error)
}

/** Approves (activating/unbanning) or rejects a document + portrait identity check and messages the owner. */
export async function adminDecideIdentityCheck(uid: string, opts: { approve: boolean; message?: string; reviewerUid?: string }) {
  const { data, error } = await sb().rpc('admin_decide_identity_check', {
    p_uid: uid,
    p_approve: opts.approve,
    p_message: opts.message ?? '',
  })
  raise(error)
  const result = (data ?? {}) as { outcome?: IdentityCheckOutcome; message?: string }
  return { outcome: result.outcome ?? (opts.approve ? 'activated' : 'rejected'), message: result.message ?? '' }
}
