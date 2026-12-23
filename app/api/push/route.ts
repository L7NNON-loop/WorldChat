import { NextResponse } from 'next/server'
import { sendNotification, setVapidDetails } from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '@/lib/push-config'
import { chatFromRow, notificationFromRow, postFromRow, storyFromRow, type Row } from '@/lib/db/mappers'
import type { AppNotification } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FRESH_MS = 15 * 60 * 1000
const MAX_FOLLOWERS = 500
const ID_PATTERN = /^[A-Za-z0-9_-]{1,180}$/

type StoredSubscription = {
  id: string
  endpoint: string
  p256dh: string
  auth_key: string
}

type PushPayload = {
  title: string
  body: string
  url: string
  tag: string
  kind: 'message' | 'publish' | 'story' | 'interaction' | 'system'
  icon?: string
  image?: string
  chatId?: string
}

type SendResult = { sent: number; removed: number; audience?: number; skipped?: string }

function db(): SupabaseClient {
  return createAdminClient()
}

async function verifyCaller(request: Request): Promise<string | null> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null
  try {
    const { data, error } = await db().auth.getUser(token)
    if (error || !data.user) return null
    return data.user.id || null
  } catch {
    return null
  }
}

function resolveOrigin(request: Request): string {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  if (configured) return configured.replace(/\/+$/, '')
  const forwardedHost = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const proto = request.headers.get('x-forwarded-proto') ?? 'https'
  if (forwardedHost) return `${proto}://${forwardedHost}`
  return new URL(request.url).origin
}

function absolute(url: string | undefined | null, origin: string): string | undefined {
  const value = (url ?? '').trim()
  if (!value) return undefined
  if (/^https?:\/\//i.test(value)) return value
  if (value.startsWith('//')) return `https:${value}`
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`
}

async function actorFor(uid: string) {
  const { data } = await db().from('profiles').select('username, name, avatar').eq('id', uid).maybeSingle()
  const profile = (data ?? null) as Row | null
  return {
    username: profile?.username?.trim() || '',
    name: profile?.name?.trim() || '',
    avatar: profile?.avatar?.trim() || '',
  }
}

async function subscriptionsFor(uid: string): Promise<StoredSubscription[]> {
  const { data } = await db().from('push_subscriptions').select('id, endpoint, p256dh, auth_key').eq('uid', uid)
  return ((data ?? []) as Row[]).filter(
    (sub) =>
      typeof sub.endpoint === 'string' && typeof sub.p256dh === 'string' && typeof sub.auth_key === 'string' && sub.endpoint.length > 0,
  ) as StoredSubscription[]
}

async function sendToUid(uid: string, payload: PushPayload): Promise<{ sent: number; removed: number }> {
  const subscriptions = await subscriptionsFor(uid)
  let sent = 0
  let removed = 0
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh ?? '', auth: sub.auth_key ?? '' } },
          JSON.stringify(payload),
          { TTL: 3600, urgency: 'high' },
        )
        sent += 1
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          removed += 1
          await db().from('push_subscriptions').delete().eq('id', sub.id).eq('uid', uid).then(() => undefined, () => undefined)
        }
      }
    }),
  )
  return { sent, removed }
}

async function broadcastToFollowers(authorUid: string, payload: PushPayload): Promise<SendResult> {
  const { data } = await db().from('follows').select('follower').eq('following', authorUid).limit(MAX_FOLLOWERS)
  const uids = ((data ?? []) as Row[])
    .map((row) => row.follower as string)
    .filter((uid) => Boolean(uid) && uid !== authorUid && ID_PATTERN.test(uid))
  let sent = 0
  let removed = 0
  for (let i = 0; i < uids.length; i += 15) {
    const batch = await Promise.all(uids.slice(i, i + 15).map((uid) => sendToUid(uid, payload)))
    for (const result of batch) {
      sent += result.sent
      removed += result.removed
    }
  }
  return { sent, removed, audience: uids.length }
}

function isFresh(createdAt: unknown): boolean {
  return typeof createdAt === 'number' && Number.isFinite(createdAt) && Date.now() - createdAt <= FRESH_MS && createdAt - Date.now() <= 60_000
}

async function notificationPayload(notification: AppNotification, origin: string): Promise<PushPayload> {
  const actor = await actorFor(notification.actorUid)
  const handle = actor.username ? `@${actor.username}` : actor.name || 'Alguém'
  const avatar = absolute(actor.avatar, origin)
  const text = (notification.text ?? '').trim()

  if (notification.type === 'message') {
    let chat: Row | null = null
    if (notification.chatId) {
      const { data: chatRow } = await db().from('chats').select('*').eq('id', notification.chatId).maybeSingle()
      if (chatRow) chat = chatFromRow(chatRow as Row)
    }
    const group = Boolean(notification.chatName || chat?.type === 'group')
    const preview = text || 'Nova mensagem'
    const groupPhoto = chat?.type === 'group' ? absolute(chat.photo, origin) : undefined
    const title = group
      ? `Nova mensagem em ${notification.chatName || chat?.name || 'grupo'}`
      : `Nova mensagem de ${handle}`
    return {
      kind: 'message',
      title,
      body: (group ? `${actor.username ? `@${actor.username}` : 'Membro'}: ${preview}` : preview).slice(0, 160),
      url: notification.chatId ? `/mensagens/${notification.chatId}` : '/mensagens',
      tag: notification.chatId ? `chat-${notification.chatId}` : 'chat',
      ...(groupPhoto || avatar ? { icon: groupPhoto || avatar } : {}),
      ...(notification.chatId ? { chatId: notification.chatId } : {}),
    }
  }

  if (notification.type === 'follow') {
    return {
      kind: 'interaction',
      title: `${handle} começou a seguir-te`,
      body: 'Toque para ver o perfil.',
      url: actor.username ? `/u/${actor.username}` : '/notificacoes',
      tag: `follow-${notification.actorUid}`,
      ...(avatar ? { icon: avatar } : {}),
    }
  }

  if (notification.type === 'system') {
    return {
      kind: 'system',
      title: 'WorldChat',
      body: text || 'Tem uma nova mensagem da equipa.',
      url: '/verificado',
      tag: `system-${notification.id}`,
    }
  }

  const titles: Record<string, string> = {
    comment: `${handle} comentou na tua publicação`,
    comment_reply: `${handle} respondeu ao teu comentário`,
    mention: `${handle} mencionou-te`,
    comment_like: `${handle} gostou do teu comentário`,
  }
  const fallbackBody: Record<string, string> = {
    comment: 'Toque para ver o comentário.',
    comment_reply: 'Toque para ver a resposta.',
    mention: 'Toque para ver a publicação.',
    comment_like: 'Toque para ver a publicação.',
  }
  const type = notification.type in titles ? notification.type : 'mention'
  return {
    kind: 'interaction',
    title: titles[type],
    body: (text ? `“${text}”` : fallbackBody[type]).slice(0, 160),
    url: notification.postId ? `/p/${notification.postId}#comentarios` : '/notificacoes',
    tag: `post-${notification.postId ?? notification.commentId ?? notification.actorUid}`,
    ...(avatar ? { icon: avatar } : {}),
  }
}

async function handleNotification(callerUid: string, toUid: string, notificationId: string, origin: string) {
  const { data } = await db()
    .from('notifications')
    .select('*')
    .eq('id', notificationId)
    .eq('user_id', toUid)
    .maybeSingle()
  if (!data) return { status: 404, result: null }
  const notification = notificationFromRow(data as Row)
  if (notification.actorUid !== callerUid) return { status: 403, result: null }
  if (!isFresh(notification.createdAt)) return { status: 409, result: null }
  if (notification.pushedAt) return { status: 200, result: { sent: 0, removed: 0, skipped: 'duplicate' } }

  if (notification.type === 'message' && notification.chatId) {
    const { data: membership } = await db()
      .from('chat_members')
      .select('user_id, chat_id')
      .eq('chat_id', notification.chatId)
      .eq('user_id', toUid)
      .maybeSingle()
    if (!membership) return { status: 403, result: null }
  }

  await db().from('notifications').update({ pushed_at: Date.now() }).eq('id', notificationId).eq('user_id', toUid).then(() => undefined, () => undefined)
  const payload = await notificationPayload(notification, origin)
  const result = await sendToUid(toUid, payload)
  return { status: 200, result }
}

async function handlePublish(callerUid: string, postId: string, origin: string) {
  const { data } = await db().from('posts').select('*').eq('id', postId).maybeSingle()
  if (!data) return { status: 404, result: null }
  const post = postFromRow(data as Row)
  if (post.uid !== callerUid) return { status: 403, result: null }
  if (!isFresh(post.createdAt)) return { status: 409, result: null }
  if (post.pushSentAt) return { status: 200, result: { sent: 0, removed: 0, skipped: 'duplicate' } }

  await db().from('posts').update({ push_sent_at: Date.now() }).eq('id', postId).then(() => undefined, () => undefined)
  const actor = await actorFor(callerUid)
  const handle = actor.username ? `@${actor.username}` : actor.name || 'Alguém'
  const avatar = absolute(actor.avatar, origin)
  const caption = (post.caption ?? '').trim()
  const fallback =
    post.type === 'balance'
      ? 'Publicou o saldo da carteira.'
      : post.type === 'stats'
        ? 'Publicou as suas estatísticas.'
        : post.type === 'text'
          ? 'Nova publicação de texto.'
          : post.type === 'video'
            ? 'Novo vídeo publicado.'
            : 'Nova foto publicada.'
  const payload: PushPayload = {
    kind: 'publish',
    title: `${handle} publicou algo novo`,
    body: (caption || fallback).slice(0, 150),
    url: `/p/${postId}`,
    tag: `post-${postId}`,
    ...(avatar ? { icon: avatar } : {}),
    ...(post.type === 'image' && post.mediaUrl ? { image: absolute(post.mediaUrl, origin) } : {}),
  }
  const result = await broadcastToFollowers(callerUid, payload)
  return { status: 200, result }
}

async function handleStory(callerUid: string, storyId: string, origin: string) {
  const { data } = await db().from('stories').select('*').eq('id', storyId).maybeSingle()
  if (!data) return { status: 404, result: null }
  const story = storyFromRow(data as Row)
  if (story.uid !== callerUid) return { status: 403, result: null }
  if (story.expiresAt <= Date.now()) return { status: 409, result: null }
  const pushSentAt = Number((data as Row).push_sent_at ?? 0)
  if (pushSentAt) return { status: 200, result: { sent: 0, removed: 0, skipped: 'duplicate' } }

  await db().from('stories').update({ push_sent_at: Date.now() }).eq('id', storyId).then(() => undefined, () => undefined)
  const actor = await actorFor(callerUid)
  const handle = actor.username ? `@${actor.username}` : actor.name || 'Alguém'
  const avatar = absolute(actor.avatar, origin)
  const payload: PushPayload = {
    kind: 'story',
    title: `${handle} publicou uma história`,
    body: (story.caption?.trim() || 'Veja antes de desaparecer.').slice(0, 150),
    url: '/',
    tag: `story-${storyId}`,
    ...(avatar ? { icon: avatar } : {}),
    ...(story.type === 'image' && story.mediaUrl ? { image: absolute(story.mediaUrl, origin) } : {}),
  }
  const result = await broadcastToFollowers(callerUid, payload)
  return { status: 200, result }
}

export async function POST(request: Request) {
  const callerUid = await verifyCaller(request)
  if (!callerUid) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const privateKey = process.env.privateKey
  if (!privateKey) return NextResponse.json({ error: 'push-not-configured' }, { status: 503 })
  setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, privateKey)

  let body: {
    kind?: string
    toUid?: string
    notificationId?: string
    postId?: string
    storyId?: string
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad-request' }, { status: 400 })
  }

  const origin = resolveOrigin(request)

  const respond = (status: number, result: SendResult | null) => {
    if (result) return NextResponse.json(result, { status })
    const error = status === 403 ? 'forbidden' : status === 409 ? 'stale' : 'not-found'
    return NextResponse.json({ error }, { status })
  }

  try {
    if (body.kind === 'notification') {
      if (!body.toUid || !body.notificationId || !ID_PATTERN.test(body.toUid) || !ID_PATTERN.test(body.notificationId)) {
        return NextResponse.json({ error: 'bad-request' }, { status: 400 })
      }
      const { status, result } = await handleNotification(callerUid, body.toUid, body.notificationId, origin)
      return respond(status, result)
    }
    if (body.kind === 'publish') {
      if (!body.postId || !ID_PATTERN.test(body.postId)) {
        return NextResponse.json({ error: 'bad-request' }, { status: 400 })
      }
      const { status, result } = await handlePublish(callerUid, body.postId, origin)
      return respond(status, result)
    }
    if (body.kind === 'story') {
      if (!body.storyId || !ID_PATTERN.test(body.storyId)) {
        return NextResponse.json({ error: 'bad-request' }, { status: 400 })
      }
      const { status, result } = await handleStory(callerUid, body.storyId, origin)
      return respond(status, result)
    }
    return NextResponse.json({ error: 'bad-request' }, { status: 400 })
  } catch {
    return NextResponse.json({ error: 'push-failed' }, { status: 500 })
  }
}
