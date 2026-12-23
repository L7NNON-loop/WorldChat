'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { postEarnings } from './constants'
import { supabaseConfigured } from './config'
import { resolvePath } from './db/loaders'
import { chatFromRow, type Row } from './db/mappers'
import { limitToLast, type QueryConstraint } from './query'
import { getSupabase } from './supabase/client'
import type { AppNotification, Chat, Commission, Post, Spend, UserProfile, Withdrawal } from './types'

export type DataState<T> = { data: T | null; loading: boolean }

type Entry = {
  value: unknown
  loaded: boolean
  refs: number
  listeners: Set<() => void>
  cleanup: (() => void) | null
  tables: string[]
  refresh: (() => void) | null
}

const MAX_ENTRIES = 160
const store = new Map<string, Entry>()
const channels = new Map<string, RealtimeChannel>()

function notify(entry: Entry) {
  entry.listeners.forEach((listener) => listener())
}

/** One shared Realtime channel per table fans change events out to every subscribed query. */
function watchTable(table: string) {
  if (channels.has(table)) return
  const channel = getSupabase()
    .channel(`wc-${table}`)
    .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      for (const entry of store.values()) {
        if (entry.tables.includes(table)) entry.refresh?.()
      }
    })
    .subscribe()
  channels.set(table, channel)
}

function evictOldEntries() {
  if (store.size <= MAX_ENTRIES) return
  for (const [key, entry] of store) {
    if (store.size <= MAX_ENTRIES - 40) break
    if (entry.refs === 0) store.delete(key)
  }
}

/** Drops cached snapshots and live listeners; called when the signed-in account changes. */
export function clearRtdbCache() {
  for (const entry of store.values()) entry.cleanup?.()
  store.clear()
  for (const channel of channels.values()) void channel.unsubscribe()
  channels.clear()
}

function acquire(key: string, tables: string[], load: (sb: SupabaseClient) => Promise<unknown>): Entry {
  let entry = store.get(key)
  if (!entry) {
    entry = { value: null, loaded: false, refs: 0, listeners: new Set(), cleanup: null, tables, refresh: null }
    store.set(key, entry)
  }
  if (!entry.cleanup) {
    entry.tables = tables
    tables.forEach(watchTable)
    let alive = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const run = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(async () => {
        if (!alive) return
        try {
          const value = await load(getSupabase())
          if (!alive) return
          entry!.value = value ?? null
        } catch (error) {
          console.warn('[v0] Supabase read failed for', key, (error as Error)?.message ?? error)
        }
        if (!alive) return
        entry!.loaded = true
        notify(entry!)
      }, 40)
    }
    entry.refresh = run
    entry.cleanup = () => {
      alive = false
      if (timer) clearTimeout(timer)
      if (entry) entry.refresh = null
    }
    run()
  }
  entry.refs += 1
  return entry
}

function release(key: string) {
  const entry = store.get(key)
  if (!entry) return
  entry.refs = Math.max(0, entry.refs - 1)
  if (entry.refs === 0 && entry.cleanup) {
    entry.cleanup()
    entry.cleanup = null
  }
  evictOldEntries()
}

function useLiveQuery<T>(key: string, tables: string[], load: (sb: SupabaseClient) => Promise<unknown>): DataState<T> {
  const loadRef = useRef(load)
  loadRef.current = load
  const [state, setState] = useState<DataState<T>>(() => {
    const cached = key ? store.get(key) : undefined
    return cached?.loaded
      ? { data: (cached.value as T | null) ?? null, loading: false }
      : { data: null, loading: Boolean(key) }
  })

  useEffect(() => {
    if (!key || !supabaseConfigured) {
      setState({ data: null, loading: false })
      return
    }
    const entry = acquire(key, tables, (sb) => loadRef.current(sb))
    const listener = () => setState({ data: (entry.value as T | null) ?? null, loading: !entry.loaded })
    entry.listeners.add(listener)
    listener()
    return () => {
      entry.listeners.delete(listener)
      release(key)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return state
}

/**
 * Live subscription to a database collection. Components that read the same data share one
 * listener, and the last snapshot stays cached in memory so returning to a screen paints
 * instantly while fresh data loads in the background.
 */
export function useRtdb<T>(path: string | null, constraints?: QueryConstraint[]): DataState<T> {
  const constraintKey = constraints?.length ? JSON.stringify(constraints) : ''
  const key = path && supabaseConfigured ? `${path}|${constraintKey}` : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const source = useMemo(() => (path ? resolvePath(path, constraints) : { tables: [], load: async () => null }), [path, constraintKey])
  return useLiveQuery<T>(key, source.tables, source.load)
}

/** Subscribes to several datasets at once and returns their values keyed by path. */
export function useRtdbMap<T>(paths: string[], limit = 0): DataState<Record<string, T>> {
  const unique = useMemo(() => [...new Set(paths)].sort(), [paths])
  const key = unique.length && supabaseConfigured ? `many:${unique.join('|')}|${limit}` : ''
  const tables = useMemo(() => [...new Set(unique.flatMap((path) => resolvePath(path).tables))], [unique])
  const load = async (sb: SupabaseClient) => {
    const out: Record<string, T> = {}
    await Promise.all(
      unique.map(async (path) => {
        const value = await resolvePath(path, limit ? [limitToLast(limit)] : undefined).load(sb)
        if (value !== null && value !== undefined) out[path] = value as T
      }),
    )
    return out
  }
  const { data, loading } = useLiveQuery<Record<string, T>>(key, tables, load)
  return { data: data ?? {}, loading }
}

export function useList<T extends { id: string }>(path: string | null, constraints?: QueryConstraint[]) {
  const { data, loading } = useRtdb<Record<string, Omit<T, 'id'> & { id?: string }>>(path, constraints)
  const list = data ? (Object.entries(data).map(([id, v]) => ({ ...v, id })) as T[]) : []
  return { list, loading }
}

export function useUser(uid: string | null | undefined) {
  const { data, loading } = useRtdb<UserProfile>(uid ? `users/${uid}` : null)
  return { user: data, loading }
}

export function useAllUsers() {
  const { data, loading } = useRtdb<Record<string, UserProfile>>('users')
  return { users: data ?? {}, loading }
}

export function useCount(path: string | null) {
  const { data } = useRtdb<Record<string, unknown>>(path)
  return data ? Object.keys(data).length : 0
}

/** Recent publications only: newest 120 by date, which keeps the feed payload small. */
export function usePosts(limit = 120) {
  const { list, loading } = useList<Post>('posts', [limitToLast(limit)])
  const posts = useMemo(() => [...list].sort((a, b) => b.createdAt - a.createdAt), [list])
  return { posts, loading }
}

export function useNotifications(uid?: string | null) {
  const { list, loading } = useList<AppNotification>(uid ? `notifications/${uid}` : null, [limitToLast(60)])
  const notifications = useMemo(() => [...list].sort((a, b) => b.createdAt - a.createdAt), [list])
  const unread = notifications.filter((n) => !n.read).length
  const unreadMessages = notifications.filter((n) => !n.read && n.type === 'message').length
  return { notifications, unread, unreadMessages, loading }
}

/**
 * Inbox data for the signed-in user: loads only the chats they belong to, instead of
 * downloading every conversation and read receipt in the database.
 */
export function useUserChats(uid?: string | null, max = 60) {
  const key = uid && supabaseConfigured ? `userchats:${uid}:${max}` : ''
  const load = async (sb: SupabaseClient) => {
    const { data, error } = await sb
      .from('chat_members')
      .select('chat_id, read_at, chats(*)')
      .eq('user_id', uid)
      .limit(max)
    if (error) throw error
    const rows = (data ?? []) as Row[]
    const chatRows = rows.map((row) => row.chats).filter(Boolean) as Row[]
    const ids = chatRows.map((chat) => chat.id)
    let memberRows: Row[] = []
    if (ids.length) {
      const res = await sb.from('chat_members').select('chat_id, user_id, is_admin').in('chat_id', ids)
      memberRows = (res.data ?? []) as Row[]
    }
    const grouped = new Map<string, Row[]>()
    for (const member of memberRows) grouped.set(member.chat_id, [...(grouped.get(member.chat_id) ?? []), member])
    const entries = chatRows
      .map((chat) => ({ id: chat.id as string, chat: chatFromRow(chat, grouped.get(chat.id) ?? []) }))
      .sort((a, b) => b.chat.updatedAt - a.chat.updatedAt)
    const reads: Record<string, number> = {}
    for (const row of rows) {
      if (row.read_at) reads[`chatReads/${row.chat_id}/${uid}`] = Number(row.read_at)
    }
    return { entries, reads }
  }
  const { data, loading } = useLiveQuery<{ entries: { id: string; chat: Chat }[]; reads: Record<string, number> }>(key, ['chat_members', 'chats'], load)
  return { entries: data?.entries ?? [], reads: data?.reads ?? {}, loading }
}

export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

/** Wallet figures shared by the wallet, verification and ads screens. */
export function useWalletBalance(uid?: string | null) {
  const { posts } = usePosts()
  const { list: withdrawals } = useList<Withdrawal>('withdrawals', [limitToLast(250)])
  const { data: spends } = useRtdb<Record<string, Spend>>(uid ? `spends/${uid}` : null)
  const { data: commissions } = useRtdb<Record<string, Commission>>(uid ? `commissions/${uid}` : null)
  // Mirror of the server's wallet_available: 1 MT for each reel from another creator watched to the end.
  const watchKey = uid && supabaseConfigured ? `watchrewards:${uid}` : ''
  const { data: watchRewards } = useLiveQuery<{ total: number }>(watchKey, ['watch_rewards'], async (sb) => {
    const { data, error } = await sb.from('watch_rewards').select('amount').eq('uid', uid)
    if (error) throw error
    const total = (data ?? []).reduce((sum, row) => sum + Number((row as { amount?: number }).amount ?? 0), 0)
    return { total }
  })

  const mine = posts.filter((p) => p.uid === uid)
  const postEarned = mine.reduce((sum, p) => sum + postEarnings(p), 0)
  const commissionTotal = Object.values(commissions ?? {}).reduce((sum, c) => sum + (c.amount ?? 0), 0)
  const watchEarned = watchRewards?.total ?? 0
  const earned = postEarned + commissionTotal + watchEarned
  const myWithdrawals = withdrawals.filter((w) => w.uid === uid).sort((a, b) => b.createdAt - a.createdAt)
  const committed = myWithdrawals.filter((w) => w.status !== 'rejected').reduce((sum, w) => sum + w.amount, 0)
  const pending = myWithdrawals.filter((w) => w.status === 'pending').reduce((sum, w) => sum + w.amount, 0)
  const spendList = Object.values(spends ?? {}).sort((a, b) => b.createdAt - a.createdAt)
  const spent = spendList.reduce((sum, s) => sum + s.amount, 0)
  const available = Math.max(0, earned - committed - spent)

  return {
    mine,
    withdrawals: myWithdrawals,
    spends: spendList,
    commissions: Object.values(commissions ?? {}).sort((a, b) => b.createdAt - a.createdAt),
    postEarned,
    commissionTotal,
    watchEarned,
    earned,
    committed,
    pending,
    spent,
    available,
  }
}
