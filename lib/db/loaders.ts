import type { SupabaseClient } from '@supabase/supabase-js'
import type { QueryConstraint } from '@/lib/query'
import {
  adOrderFromRow,
  chatFromRow,
  commentFromRow,
  commissionFromRow,
  creatorRequestFromRow,
  identityCheckFromRow,
  messageFromRow,
  notificationFromRow,
  postFromRow,
  profileFromRow,
  reportFromRow,
  spendFromRow,
  storyFromRow,
  ticketFromRow,
  verificationOrderFromRow,
  withdrawalFromRow,
  type Row,
} from './mappers'

export type PathSource = {
  tables: string[]
  load: (sb: SupabaseClient) => Promise<unknown>
}

const listLimit = (constraints?: QueryConstraint[], fallback = 200) => {
  const limit = constraints?.find((c) => c.type === 'limitToLast')
  return limit ? limit.count : fallback
}

const byId = <T,>(rows: Row[] | null, map: (row: Row) => T): Record<string, T> => {
  const out: Record<string, T> = {}
  for (const row of rows ?? []) out[row.id] = map(row)
  return out
}

async function single(sb: SupabaseClient, table: string, column: string, value: string) {
  const { data, error } = await sb.from(table).select('*').eq(column, value).maybeSingle()
  if (error) throw error
  return (data as Row | null) ?? null
}

/** Accounts connected to the signed-in user by a block in either direction. */
async function hiddenBlockIds(sb: SupabaseClient): Promise<Set<string>> {
  const { data: session } = await sb.auth.getSession()
  const uid = session.session?.user.id
  if (!uid) return new Set()
  const { data } = await sb.from('blocks').select('blocker, blocked').or(`blocker.eq.${uid},blocked.eq.${uid}`)
  const hidden = new Set<string>()
  for (const row of (data ?? []) as { blocker?: string | null; blocked?: string | null }[]) {
    const other: string | null | undefined = row.blocker === uid ? row.blocked : row.blocker
    if (other && other !== uid) hidden.add(other)
  }
  return hidden
}

type Waiter<T> = { resolve: (value: T) => void; reject: (error: unknown) => void }

type LikeBatch = {
  ids: Set<string>
  waiters: Map<string, Waiter<Record<string, string>>[]>
  scheduled: boolean
}
const likeQueues = new WeakMap<SupabaseClient, LikeBatch>()

/** Collects the like reads of every feed card scheduled in the same tick into one query. */
function loadPostLikes(sb: SupabaseClient, postId: string): Promise<Record<string, string>> {
  let queue = likeQueues.get(sb)
  if (!queue) {
    queue = { ids: new Set(), waiters: new Map(), scheduled: false }
    likeQueues.set(sb, queue)
  }
  const batch = queue
  batch.ids.add(postId)
  return new Promise((resolve, reject) => {
    const list = batch.waiters.get(postId) ?? []
    list.push({ resolve, reject })
    batch.waiters.set(postId, list)
    if (batch.scheduled) return
    batch.scheduled = true
    queueMicrotask(async () => {
      const ids = [...batch.ids]
      const waiters = batch.waiters
      batch.ids = new Set()
      batch.waiters = new Map()
      batch.scheduled = false
      const { data, error } = await sb.from('post_likes').select('post_id, uid, value').in('post_id', ids)
      if (error) {
        for (const list of waiters.values()) for (const waiter of list) waiter.reject(error)
        return
      }
      const grouped = new Map<string, Record<string, string>>()
      for (const row of (data ?? []) as Row[]) {
        const key = String(row.post_id)
        const bucket = grouped.get(key) ?? {}
        bucket[String(row.uid)] = String(row.value)
        grouped.set(key, bucket)
      }
      for (const [id, list] of waiters) {
        const value = grouped.get(id) ?? {}
        for (const waiter of list) waiter.resolve(value)
      }
    })
  })
}

type SaveBatch = {
  ids: Set<string>
  waiters: Map<string, Waiter<number | null>[]>
  scheduled: boolean
}
const saveQueues = new WeakMap<SupabaseClient, Map<string, SaveBatch>>()

/** Collects the per-post save checks of one account scheduled in the same tick into one query. */
function loadPostSave(sb: SupabaseClient, uid: string, postId: string): Promise<number | null> {
  let byUid = saveQueues.get(sb)
  if (!byUid) {
    byUid = new Map()
    saveQueues.set(sb, byUid)
  }
  let batch = byUid.get(uid)
  if (!batch) {
    batch = { ids: new Set(), waiters: new Map(), scheduled: false }
    byUid.set(uid, batch)
  }
  const current = batch
  current.ids.add(postId)
  return new Promise((resolve, reject) => {
    const list = current.waiters.get(postId) ?? []
    list.push({ resolve, reject })
    current.waiters.set(postId, list)
    if (current.scheduled) return
    current.scheduled = true
    queueMicrotask(async () => {
      const ids = [...current.ids]
      const waiters = current.waiters
      current.ids = new Set()
      current.waiters = new Map()
      current.scheduled = false
      const { data, error } = await sb
        .from('saves')
        .select('post_id, created_at')
        .eq('user_id', uid)
        .in('post_id', ids)
      if (error) {
        for (const list of waiters.values()) for (const waiter of list) waiter.reject(error)
        return
      }
      const saved = new Map<string, number>()
      for (const row of (data ?? []) as Row[]) saved.set(String(row.post_id), Number(row.created_at))
      for (const [id, list] of waiters) {
        const value = saved.get(id) ?? null
        for (const waiter of list) waiter.resolve(value)
      }
    })
  })
}

async function signedIdentity(sb: SupabaseClient, check: Row) {
  const sign = async (value: string) => {
    if (!value?.startsWith('identity:')) return value
    const path = value.slice('identity:'.length)
    const { data } = await sb.storage.from('identity').createSignedUrl(path, 3600)
    return data?.signedUrl ?? ''
  }
  const [documentUrl, portraitUrl] = await Promise.all([sign(check.document_url), sign(check.portrait_url)])
  return identityCheckFromRow(check, { documentUrl, portraitUrl })
}

/**
 * Maps the Firebase Realtime Database paths used across the app to relational Supabase
 * queries. Keeping the same path vocabulary lets every screen read from Postgres while
 * the UI stays unaware of the storage change.
 */
export function resolvePath(path: string, constraints?: QueryConstraint[]): PathSource {
  const parts = path.split('/').filter(Boolean)
  const [head, a, b] = parts
  const limit = listLimit(constraints, 0)

  switch (head) {
    case 'users': {
      if (a) {
        return {
          tables: ['profiles'],
          load: async (sb) => {
            const row = await single(sb, 'profiles_full', 'id', a)
            return row ? profileFromRow(row) : null
          },
        }
      }
      return {
        tables: ['profiles'],
        load: async (sb) => {
          const { data, error } = await sb.from('profiles_full').select('*').order('created_at', { ascending: true })
          if (error) throw error
          return byId(data as Row[], profileFromRow)
        },
      }
    }

    case 'usernames': {
      return {
        tables: ['profiles'],
        load: async (sb) => {
          const { data, error } = await sb.from('profiles').select('id').eq('username_key', a).maybeSingle()
          if (error) throw error
          return (data as Row | null)?.id ?? null
        },
      }
    }

    case 'posts': {
      if (a) {
        return {
          tables: ['posts', 'blocks'],
          load: async (sb) => {
            const row = await single(sb, 'posts', 'id', a)
            if (!row) return null
            const hidden = await hiddenBlockIds(sb)
            return hidden.has(String(row.uid)) ? null : postFromRow(row)
          },
        }
      }
      return {
        tables: ['posts', 'blocks'],
        load: async (sb) => {
          const hidden = await hiddenBlockIds(sb)
          const { data, error } = await sb
            .from('posts')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(limit || 120)
          if (error) throw error
          const visible = ((data ?? []) as Row[]).filter((row) => !hidden.has(String(row.uid)))
          return byId(visible, postFromRow)
        },
      }
    }

    case 'likes': {
      return {
        tables: ['post_likes'],
        load: async (sb) => {
          if (!a) return {}
          return loadPostLikes(sb, a)
        },
      }
    }

    case 'saves': {
      if (a && b) {
        return {
          tables: ['saves'],
          load: async (sb) => loadPostSave(sb, a, b),
        }
      }
      return {
        tables: ['saves'],
        load: async (sb) => {
          const { data, error } = await sb.from('saves').select('post_id, created_at').eq('user_id', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.post_id] = Number(row.created_at)
          return out
        },
      }
    }

    case 'following':
    case 'followers': {
      if (head === 'following' && a && b) {
        return {
          tables: ['follows'],
          load: async (sb) => {
            const { data, error } = await sb.from('follows').select('created_at').eq('follower', a).eq('following', b).maybeSingle()
            if (error) throw error
            return (data as Row | null)?.created_at ?? null
          },
        }
      }
      return {
        tables: ['follows'],
        load: async (sb) => {
          const mine = head === 'following' ? 'following' : 'follower'
          const other = head === 'following' ? 'follower' : 'following'
          const { data, error } = await sb.from('follows').select(`${mine}, created_at`).eq(other, a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row[mine]] = Number(row.created_at)
          return out
        },
      }
    }

    case 'friends': {
      if (a && b) {
        return {
          tables: ['friends'],
          load: async (sb) => {
            const { data, error } = await sb.from('friends').select('since').eq('user_id', a).eq('friend_id', b).maybeSingle()
            if (error) throw error
            return (data as Row | null)?.since ?? null
          },
        }
      }
      return {
        tables: ['friends'],
        load: async (sb) => {
          const { data, error } = await sb.from('friends').select('friend_id, since').eq('user_id', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.friend_id] = Number(row.since)
          return out
        },
      }
    }

    case 'friendRequests': {
      if (a && b) {
        return {
          tables: ['friend_requests'],
          load: async (sb) => {
            const { data, error } = await sb.from('friend_requests').select('*').eq('to_id', a).eq('from_id', b).maybeSingle()
            if (error) throw error
            const row = data as Row | null
            return row ? { from: row.from_id, createdAt: Number(row.created_at) } : null
          },
        }
      }
      if (a) {
        return {
          tables: ['friend_requests'],
          load: async (sb) => {
            const { data, error } = await sb.from('friend_requests').select('*').eq('to_id', a)
            if (error) throw error
            const out: Record<string, { from: string; createdAt: number }> = {}
            for (const row of (data ?? []) as Row[]) out[row.from_id] = { from: row.from_id, createdAt: Number(row.created_at) }
            return out
          },
        }
      }
      return {
        tables: ['friend_requests'],
        load: async (sb) => {
          const { data: session } = await sb.auth.getSession()
          const uid = session.session?.user.id
          if (!uid) return {}
          const { data, error } = await sb.from('friend_requests').select('*').eq('to_id', uid)
          if (error) throw error
          const out: Record<string, Record<string, { from: string; createdAt: number }>> = {}
          for (const row of (data ?? []) as Row[]) {
            out[row.to_id] = out[row.to_id] ?? {}
            out[row.to_id][row.from_id] = { from: row.from_id, createdAt: Number(row.created_at) }
          }
          return out
        },
      }
    }

    case 'blocks': {
      return {
        tables: ['blocks'],
        load: async (sb) => {
          const { data, error } = await sb.from('blocks').select('created_at').eq('blocker', a).eq('blocked', b).maybeSingle()
          if (error) throw error
          return (data as Row | null)?.created_at ?? null
        },
      }
    }

    case 'blockedByMe': {
      return {
        tables: ['blocks'],
        load: async (sb) => {
          if (!a) return {}
          const { data, error } = await sb.from('blocks').select('blocked, created_at').eq('blocker', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[String(row.blocked)] = Number(row.created_at)
          return out
        },
      }
    }

    case 'blockedByOther': {
      return {
        tables: ['blocks'],
        load: async (sb) => {
          if (!a) return {}
          const { data, error } = await sb.from('blocks').select('blocker, created_at').eq('blocked', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[String(row.blocker)] = Number(row.created_at)
          return out
        },
      }
    }

    case 'stories': {
      return {
        tables: ['stories', 'blocks'],
        load: async (sb) => {
          const hidden = await hiddenBlockIds(sb)
          const { data, error } = await sb
            .from('stories')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(limit || 150)
          if (error) throw error
          const visible = ((data ?? []) as Row[]).filter((row) => !hidden.has(String(row.uid)))
          return byId(visible, storyFromRow)
        },
      }
    }

    case 'comments': {
      return {
        tables: ['comments'],
        load: async (sb) => {
          const { data, error } = await sb
            .from('comments')
            .select('*')
            .eq('post_id', a)
            .order('created_at', { ascending: true })
            .limit(limit || 100)
          if (error) throw error
          return byId(data as Row[], commentFromRow)
        },
      }
    }

    case 'commentLikes': {
      return {
        tables: ['comment_likes'],
        load: async (sb) => {
          const { data, error } = await sb.from('comment_likes').select('uid, created_at').eq('post_id', a).eq('comment_id', b)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.uid] = Number(row.created_at)
          return out
        },
      }
    }

    case 'chats': {
      if (a) {
        return {
          tables: ['chats', 'chat_members'],
          load: async (sb) => {
            const { data: chat, error } = await sb.from('chats').select('*').eq('id', a).maybeSingle()
            if (error) throw error
            if (!chat) return null
            const { data: members } = await sb.from('chat_members').select('user_id, is_admin').eq('chat_id', a)
            return chatFromRow(chat as Row, (members ?? []) as Row[])
          },
        }
      }
      return {
        tables: ['chats', 'chat_members'],
        load: async (sb) => {
          const [{ data: chats, error }, { data: members }] = await Promise.all([
            sb.from('chats').select('*').order('updated_at', { ascending: false }).limit(limit || 100),
            sb.from('chat_members').select('chat_id, user_id, is_admin'),
          ])
          if (error) throw error
          const grouped = new Map<string, Row[]>()
          for (const m of (members ?? []) as Row[]) grouped.set(m.chat_id, [...(grouped.get(m.chat_id) ?? []), m])
          const out: Record<string, ReturnType<typeof chatFromRow>> = {}
          for (const row of (chats ?? []) as Row[]) out[row.id] = chatFromRow(row, grouped.get(row.id) ?? [])
          return out
        },
      }
    }

    case 'messages': {
      return {
        tables: ['messages'],
        load: async (sb) => {
          const { data, error } = await sb
            .from('messages')
            .select('*')
            .eq('chat_id', a)
            .order('created_at', { ascending: true })
            .limit(limit || 300)
          if (error) throw error
          return byId(data as Row[], messageFromRow)
        },
      }
    }

    case 'typing':
    case 'recording': {
      const column = head === 'typing' ? 'typing_at' : 'recording_at'
      return {
        tables: ['chat_activity'],
        load: async (sb) => {
          const { data, error } = await sb.from('chat_activity').select(`user_id, ${column}`).eq('chat_id', a).not(column, 'is', null)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.user_id] = Number(row[column])
          return out
        },
      }
    }

    case 'chatReads':
    case 'chatDelivered': {
      const column = head === 'chatReads' ? 'read_at' : 'delivered_at'
      if (b) {
        return {
          tables: ['chat_members'],
          load: async (sb) => {
            const { data, error } = await sb.from('chat_members').select(column).eq('chat_id', a).eq('user_id', b).maybeSingle()
            if (error) throw error
            return (data as Row | null)?.[column] ?? null
          },
        }
      }
      return {
        tables: ['chat_members'],
        load: async (sb) => {
          const { data, error } = await sb.from('chat_members').select(`user_id, ${column}`).eq('chat_id', a).not(column, 'is', null)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.user_id] = Number(row[column])
          return out
        },
      }
    }

    case 'pollVotes': {
      return {
        tables: ['poll_votes'],
        load: async (sb) => {
          const { data, error } = await sb.from('poll_votes').select('message_id, user_id, option_id').eq('chat_id', a)
          if (error) throw error
          const out: Record<string, Record<string, string>> = {}
          for (const row of (data ?? []) as Row[]) {
            out[row.message_id] = out[row.message_id] ?? {}
            out[row.message_id][row.user_id] = row.option_id
          }
          return out
        },
      }
    }

    case 'identityChecks': {
      if (a) {
        return {
          tables: ['identity_checks'],
          load: async (sb) => {
            const row = await single(sb, 'identity_checks', 'user_id', a)
            return row ? signedIdentity(sb, row) : null
          },
        }
      }
      return {
        tables: ['identity_checks'],
        load: async (sb) => {
          const { data, error } = await sb.from('identity_checks').select('*').order('created_at', { ascending: true })
          if (error) throw error
          const checks = await Promise.all(((data ?? []) as Row[]).map((row) => signedIdentity(sb, row)))
          const out: Record<string, ReturnType<typeof identityCheckFromRow>> = {}
          for (const check of checks) out[check.id] = check
          return out
        },
      }
    }

    case 'creatorRequests': {
      if (a) {
        return {
          tables: ['creator_requests'],
          load: async (sb) => {
            const row = await single(sb, 'creator_requests', 'user_id', a)
            return row ? creatorRequestFromRow(row) : null
          },
        }
      }
      return {
        tables: ['creator_requests'],
        load: async (sb) => {
          const { data, error } = await sb.from('creator_requests').select('*')
          if (error) throw error
          const out: Record<string, ReturnType<typeof creatorRequestFromRow>> = {}
          for (const row of (data ?? []) as Row[]) out[row.user_id] = creatorRequestFromRow(row)
          return out
        },
      }
    }

    case 'settings': {
      return {
        tables: ['app_settings'],
        load: async (sb) => {
          const { data, error } = await sb.from('app_settings').select('value').eq('key', a).maybeSingle()
          if (error) throw error
          return (data as Row | null)?.value ?? null
        },
      }
    }

    case 'payoutMethods': {
      return {
        tables: ['payout_methods'],
        load: async (sb) => {
          const { data, error } = await sb.from('payout_methods').select('method, name, phone').eq('user_id', a).maybeSingle()
          if (error) throw error
          return data ?? null
        },
      }
    }

    case 'profilePhotos': {
      return {
        tables: ['profile_photos'],
        load: async (sb) => {
          const { data, error } = await sb.from('profile_photos').select('*').eq('user_id', a).order('created_at', { ascending: true })
          if (error) throw error
          const out: Record<string, { url: string; kind: string; createdAt: number }> = {}
          for (const row of (data ?? []) as Row[]) out[row.id] = { url: row.url, kind: row.kind, createdAt: Number(row.created_at) }
          return out
        },
      }
    }

    case 'photoLikes': {
      return {
        tables: ['photo_likes'],
        load: async (sb) => {
          const { data, error } = await sb.from('photo_likes').select('user_id, created_at').eq('photo_id', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.user_id] = Number(row.created_at)
          return out
        },
      }
    }

    case 'photoSaves': {
      return {
        tables: ['photo_saves'],
        load: async (sb) => {
          const { data, error } = await sb.from('photo_saves').select('created_at').eq('user_id', a).eq('photo_id', b).maybeSingle()
          if (error) throw error
          return (data as Row | null)?.created_at ?? null
        },
      }
    }

    case 'referrals': {
      return {
        tables: ['referrals'],
        load: async (sb) => {
          const { data, error } = await sb.from('referrals').select('invited_id, created_at').eq('inviter_id', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.invited_id] = Number(row.created_at)
          return out
        },
      }
    }

    case 'referralClicks': {
      return {
        tables: ['referral_clicks'],
        load: async (sb) => {
          const { data, error } = await sb.from('referral_clicks').select('id, created_at').eq('uid', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.id] = Number(row.created_at)
          return out
        },
      }
    }

    case 'commissions': {
      return {
        tables: ['commissions'],
        load: async (sb) => {
          const { data, error } = await sb.from('commissions').select('*').eq('uid', a)
          if (error) throw error
          const out: Record<string, ReturnType<typeof commissionFromRow>> = {}
          for (const row of (data ?? []) as Row[]) out[row.id] = commissionFromRow(row)
          return out
        },
      }
    }

    case 'spends': {
      return {
        tables: ['spends'],
        load: async (sb) => {
          const { data, error } = await sb.from('spends').select('*').eq('uid', a)
          if (error) throw error
          const out: Record<string, ReturnType<typeof spendFromRow>> = {}
          for (const row of (data ?? []) as Row[]) out[row.id] = spendFromRow(row)
          return out
        },
      }
    }

    case 'notifications': {
      return {
        tables: ['notifications'],
        load: async (sb) => {
          const { data, error } = await sb
            .from('notifications')
            .select('*')
            .eq('user_id', a)
            .order('created_at', { ascending: false })
            .limit(limit || 60)
          if (error) throw error
          return byId(data as Row[], notificationFromRow)
        },
      }
    }

    case 'withdrawals': {
      return {
        tables: ['withdrawals'],
        load: async (sb) => {
          const { data, error } = await sb.from('withdrawals').select('*').order('created_at', { ascending: false }).limit(limit || 250)
          if (error) throw error
          return byId(data as Row[], withdrawalFromRow)
        },
      }
    }

    case 'verificationOrders': {
      return {
        tables: ['verification_orders'],
        load: async (sb) => {
          const { data, error } = await sb.from('verification_orders').select('*').order('created_at', { ascending: false })
          if (error) throw error
          return byId(data as Row[], verificationOrderFromRow)
        },
      }
    }

    case 'adOrders': {
      return {
        tables: ['ad_orders'],
        load: async (sb) => {
          const { data, error } = await sb.from('ad_orders').select('*').order('created_at', { ascending: false })
          if (error) throw error
          return byId(data as Row[], adOrderFromRow)
        },
      }
    }

    case 'reports': {
      return {
        tables: ['reports'],
        load: async (sb) => {
          const { data, error } = await sb.from('reports').select('*').order('created_at', { ascending: false })
          if (error) throw error
          return byId(data as Row[], reportFromRow)
        },
      }
    }

    case 'tickets': {
      return {
        tables: ['tickets', 'ticket_replies'],
        load: async (sb) => {
          const [{ data: tickets, error }, { data: replies }] = await Promise.all([
            sb.from('tickets').select('*').order('created_at', { ascending: false }).limit(limit || 80),
            sb.from('ticket_replies').select('*'),
          ])
          if (error) throw error
          const grouped = new Map<string, Row[]>()
          for (const reply of (replies ?? []) as Row[]) grouped.set(reply.ticket_id, [...(grouped.get(reply.ticket_id) ?? []), reply])
          const out: Record<string, ReturnType<typeof ticketFromRow>> = {}
          for (const row of (tickets ?? []) as Row[]) out[row.id] = ticketFromRow(row, grouped.get(row.id) ?? [])
          return out
        },
      }
    }

    case 'userChats': {
      return {
        tables: ['chat_members', 'chats'],
        load: async (sb) => {
          const { data, error } = await sb.from('chat_members').select('chat_id, joined_at').eq('user_id', a)
          if (error) throw error
          const out: Record<string, number> = {}
          for (const row of (data ?? []) as Row[]) out[row.chat_id] = Number(row.joined_at ?? 0)
          return out
        },
      }
    }

    default:
      return { tables: [], load: async () => null }
  }
}

export { chatFromRow }
