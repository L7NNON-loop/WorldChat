import { sendNotification, setVapidDetails } from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '@/lib/push-config'

export type ServerPushPayload = {
  title: string
  body: string
  url: string
  tag: string
  kind: 'message' | 'publish' | 'story' | 'interaction' | 'system' | 'assistant'
  icon?: string
  image?: string
  chatId?: string
}

type StoredSubscription = {
  id: string
  endpoint: string
  p256dh: string
  auth_key: string
}

/**
 * True when the push service says this subscription can never be delivered again: it expired,
 * or it was created with an older VAPID key (the device will subscribe again on next launch).
 */
export function isStalePushError(error: unknown): boolean {
  const status = (error as { statusCode?: number }).statusCode
  if (status === 404 || status === 410) return true
  if (status !== 403) return false
  const body = String((error as { body?: string }).body ?? '')
  return /VAPID/i.test(body) || /credentials/i.test(body)
}

/**
 * Delivers a Web Push alert to every device the person registered. This runs from trusted
 * server code (for example the assistant reply handler), so it needs no browser session
 * and reaches phones even when the app is closed.
 */
export async function sendPushToUid(uid: string, payload: ServerPushPayload): Promise<{ sent: number; removed: number }> {
  const privateKey = process.env.privateKey
  if (!privateKey || !uid) return { sent: 0, removed: 0 }
  setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, privateKey)

  const db = createAdminClient()
  const { data } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth_key').eq('uid', uid)
  const subscriptions = ((data ?? []) as StoredSubscription[]).filter(
    (sub) =>
      typeof sub.endpoint === 'string' && typeof sub.p256dh === 'string' && typeof sub.auth_key === 'string' && sub.endpoint.length > 0,
  )

  let sent = 0
  let removed = 0
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
          JSON.stringify(payload),
          { TTL: 3600, urgency: 'high' },
        )
        sent += 1
      } catch (error) {
        if (isStalePushError(error)) {
          removed += 1
          await db.from('push_subscriptions').delete().eq('id', sub.id).eq('uid', uid).then(() => undefined, () => undefined)
        }
      }
    }),
  )
  return { sent, removed }
}
