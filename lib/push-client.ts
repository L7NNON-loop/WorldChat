'use client'

import { supabaseConfigured } from './config'
import { VAPID_PUBLIC_KEY } from './push-config'
import { getSupabase } from './supabase/client'

export type PushRequest =
  | { kind: 'notification'; toUid: string; notificationId: string }
  | { kind: 'publish'; postId: string }
  | { kind: 'story'; storyId: string }

function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    window.isSecureContext
  )
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

async function subscriptionId(endpoint: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function ensureWorker() {
  // The production worker caches pages for offline use; the dev build skips that so
  // hot reload keeps working in local previews while push still functions.
  const dev = process.env.NODE_ENV !== 'production'
  const existing = await navigator.serviceWorker.getRegistration('/')
  const registration = existing ?? (await navigator.serviceWorker.register(dev ? '/sw.js?dev=1' : '/sw.js'))
  await navigator.serviceWorker.ready
  return registration
}

let subscriptionCache: { value: boolean; at: number } | null = null

function invalidateSubscriptionCache() {
  subscriptionCache = null
}

/**
 * True only when this device has a live push subscription the server can deliver to.
 * The mere presence of PushManager is not enough: without permission/subscription no
 * server push will ever arrive, so callers must fall back to local alerts.
 */
export async function hasPushSubscription(uid?: string): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  if (subscriptionCache && Date.now() - subscriptionCache.at < 10_000) return subscriptionCache.value
  try {
    const registration = await navigator.serviceWorker.getRegistration('/')
    const subscription = registration ? await registration.pushManager.getSubscription() : null
    let value = Boolean(subscription)
    if (value && subscription && uid) {
      // A browser subscription only reaches this device when the server saved it for this account.
      const id = await subscriptionId(subscription.endpoint)
      const { data, error } = await getSupabase().from('push_subscriptions').select('id').eq('id', id).eq('uid', uid).maybeSingle()
      value = !error && Boolean(data)
    }
    subscriptionCache = { value, at: Date.now() }
    return value
  } catch {
    return false
  }
}

/** Creates (or reuses) this device's push subscription and saves it for the signed-in account. */
export async function syncPushSubscription(uid: string): Promise<void> {
  if (!uid || !pushSupported() || Notification.permission !== 'granted') return
  try {
    const registration = await ensureWorker()
    const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    let subscription = await registration.pushManager.getSubscription()
    if (subscription) {
      // A rotated VAPID key invalidates old subscriptions; replace them so alerts keep arriving.
      const current = subscription.options?.applicationServerKey
      const sameKey =
        current &&
        current.byteLength === applicationServerKey.byteLength &&
        new Uint8Array(current).every((byte, index) => byte === applicationServerKey[index])
      if (!sameKey) {
        await subscription.unsubscribe().catch(() => {})
        subscription = null
      }
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      })
    }
    const json = subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return
    const id = await subscriptionId(json.endpoint)
    // The database validates the payload and binds the row to the signed-in account.
    const { error } = await getSupabase().rpc('save_push_subscription', {
      p_id: id,
      p_endpoint: json.endpoint,
      p_p256dh: json.keys.p256dh,
      p_auth_key: json.keys.auth,
      p_user_agent: (navigator.userAgent || '').slice(0, 160),
    })
    if (error) throw error
    invalidateSubscriptionCache()
  } catch {
    /* Push registration is best-effort; in-app alerts keep working without it. */
  }
}

/** Removes this device's push subscription when alerts are turned off or permission is revoked. */
export async function dropPushSubscription(uid: string): Promise<void> {
  if (!uid || typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.getRegistration('/')
    const subscription = registration ? await registration.pushManager.getSubscription() : null
    if (!subscription) return
    const id = await subscriptionId(subscription.endpoint)
    await getSupabase().from('push_subscriptions').delete().eq('id', id).eq('uid', uid)
    await subscription.unsubscribe().catch(() => {})
    invalidateSubscriptionCache()
  } catch {
    /* ignore */
  }
}

/** Asks the server to deliver Web Push alerts for an action that just happened. */
export async function requestPush(request: PushRequest): Promise<void> {
  try {
    if (!supabaseConfigured) return
    const { data } = await getSupabase().auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    const send = async (forceRefresh: boolean) => {
      const session = forceRefresh ? (await getSupabase().auth.refreshSession()).data.session : data.session
      const accessToken = session?.access_token ?? token
      return fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(request),
        keepalive: true,
      })
    }
    const response = await send(false)
    // A cached access token can be rejected after a long session; retry once with a fresh one.
    if (response.status === 401) await send(true)
  } catch {
    /* Notifications must never block the action that triggered them. */
  }
}
