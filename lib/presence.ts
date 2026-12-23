'use client'

import { useSyncExternalStore } from 'react'
import { timeAgo } from './constants'
import { getSupabase } from './supabase/client'
import type { UserProfile } from './types'

/** A visible tab reports activity this often. */
export const PRESENCE_HEARTBEAT_MS = 60_000
/** A heartbeat older than this means the person has left the app. */
export const PRESENCE_WINDOW_MS = 150_000
const LABEL_TICK_MS = 30_000

type PresenceUser = Pick<UserProfile, 'online' | 'lastSeen'>

let serverOffset = 0
let accessToken = ''

/** Server-aligned clock, so activity labels stay accurate even when a device clock is off. */
export function presenceNow() {
  return Date.now() + serverOffset
}

export function isUserOnline(user?: PresenceUser | null, now = presenceNow()) {
  if (!user?.online || !user.lastSeen) return false
  return now - user.lastSeen <= PRESENCE_WINDOW_MS
}

export function inactivityLabel(user?: PresenceUser | null, now = presenceNow()) {
  if (!user) return ''
  if (isUserOnline(user, now)) return 'Ativo agora'
  if (!user.lastSeen) return 'Inativo'
  return `Inativo há ${timeAgo(user.lastSeen, now)}`
}

/** Records the signed-in account's activity using the server timestamp. */
export async function sendPresence(online: boolean) {
  const sb = getSupabase()
  const { data } = await sb.auth.getSession()
  const session = data.session
  if (!session?.user) return
  accessToken = session.access_token
  const { data: serverNow, error } = await sb.rpc('touch_presence', { p_online: online })
  if (!error && typeof serverNow === 'number' && serverNow > 0) {
    serverOffset = serverNow - Date.now()
    return
  }
  // Older databases without the RPC still keep presence on the profiles row.
  await sb
    .from('profiles')
    .update({ online, last_seen: Date.now() })
    .eq('id', session.user.id)
    .then(() => undefined, () => undefined)
}

/** Best-effort "inactive" report that survives the tab or app closing. */
export function reportOfflineOnUnload() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key || !accessToken) return
  void fetch(`${url}/rest/v1/rpc/touch_presence`, {
    method: 'POST',
    keepalive: true,
    headers: { apikey: key, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_online: false }),
  }).catch(() => undefined)
}

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null
let tick = Date.now()

function subscribe(listener: () => void) {
  tick = presenceNow()
  listeners.add(listener)
  if (!timer) {
    timer = setInterval(() => {
      tick = presenceNow()
      listeners.forEach((notify) => notify())
    }, LABEL_TICK_MS)
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size && timer) {
      clearInterval(timer)
      timer = null
    }
  }
}

/** Current server-aligned time; re-renders periodically so "inativo há …" ages on screen. */
export function usePresenceNow() {
  return useSyncExternalStore(
    subscribe,
    () => tick,
    () => tick,
  )
}
